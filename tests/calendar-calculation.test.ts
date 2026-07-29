/**
 * Test: Working Calendar Engine — Calculation Engine
 *
 * Phase 5.4 — Comprehensive unit tests for the core calculation functions:
 * - resolveWorkingWeek()
 * - resolveExceptions()
 * - isWorkingDay()
 * - getNextWorkingDay()
 * - getPreviousWorkingDay()
 * - addWorkingDays()
 * - subtractWorkingDays()
 * - countWorkingDays()
 *
 * Uses a D1 mock that handles the SQL patterns issued by the calendar service.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import {
  resolveWorkingWeek,
  resolveExceptions,
  isWorkingDay,
  getNextWorkingDay,
  getPreviousWorkingDay,
  addWorkingDays,
  subtractWorkingDays,
  countWorkingDays,
} from '../src/lib/calendar/calendar-calculation-engine';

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
  public workingDays: any[] = [];
  public exceptions: any[] = [];

  prepare(sql: string) { return new Stmt(this, sql); }

  _query(sql: string, params: any[], mode: string): any {
    const s = sql.toLowerCase().replace(/\s+/g, ' ').trim();

    // ── SELECT from calendar_working_days (resolveWorkingWeek)
    if (s.includes('from calendar_working_days') && s.includes('calendar_id = ?')) {
      const calendarId = params[0];
      const rows = this.workingDays
        .filter(d => d.calendar_id === calendarId)
        .sort((a: any, b: any) => a.weekday - b.weekday);
      if (mode === 'all') return rows;
      return rows[0] || null;
    }

    // ── SELECT from calendar_exceptions (non-recurring in range)
    if (s.includes('from calendar_exceptions') && s.includes('is_recurring = 0') && s.includes('exception_date >=')) {
      const calendarId = params[0];
      const dateFrom = params[1];
      const dateTo = params[2];
      const rows = this.exceptions.filter(e =>
        e.calendar_id === calendarId &&
        e.is_recurring === 0 &&
        e.exception_date >= dateFrom &&
        e.exception_date <= dateTo
      );
      if (mode === 'all') return rows;
      return rows[0] || null;
    }

    // ── SELECT from calendar_exceptions (all recurring)
    if (s.includes('from calendar_exceptions') && s.includes('is_recurring = 1') && !s.includes('exception_date >=')) {
      const calendarId = params[0];
      const rows = this.exceptions.filter(e =>
        e.calendar_id === calendarId &&
        e.is_recurring === 1
      );
      if (mode === 'all') return rows;
      return rows[0] || null;
    }

    // Default
    if (mode === 'all') return [];
    return null;
  }
}

// ─── Test Fixtures ────────────────────────────────────────────────────────────

const CAL_ID = 'cal-001';

/** Mon-Fri working (standard 5-day week) */
function seed5DayWeek(db: D1Mock) {
  db.workingDays = [
    { calendar_id: CAL_ID, weekday: 0, is_working_day: 0 }, // Sun off
    { calendar_id: CAL_ID, weekday: 1, is_working_day: 1 }, // Mon
    { calendar_id: CAL_ID, weekday: 2, is_working_day: 1 }, // Tue
    { calendar_id: CAL_ID, weekday: 3, is_working_day: 1 }, // Wed
    { calendar_id: CAL_ID, weekday: 4, is_working_day: 1 }, // Thu
    { calendar_id: CAL_ID, weekday: 5, is_working_day: 1 }, // Fri
    { calendar_id: CAL_ID, weekday: 6, is_working_day: 0 }, // Sat off
  ];
}

/** Mon-Sat working (6-day week, manufacturing standard) */
function seed6DayWeek(db: D1Mock) {
  db.workingDays = [
    { calendar_id: CAL_ID, weekday: 0, is_working_day: 0 }, // Sun off
    { calendar_id: CAL_ID, weekday: 1, is_working_day: 1 }, // Mon
    { calendar_id: CAL_ID, weekday: 2, is_working_day: 1 }, // Tue
    { calendar_id: CAL_ID, weekday: 3, is_working_day: 1 }, // Wed
    { calendar_id: CAL_ID, weekday: 4, is_working_day: 1 }, // Thu
    { calendar_id: CAL_ID, weekday: 5, is_working_day: 1 }, // Fri
    { calendar_id: CAL_ID, weekday: 6, is_working_day: 1 }, // Sat
  ];
}

function addHoliday(db: D1Mock, date: string, name: string, recurring = false) {
  db.exceptions.push({
    calendar_id: CAL_ID,
    exception_date: date,
    exception_type: 'holiday',
    exception_category: 'national_holiday',
    name,
    is_recurring: recurring ? 1 : 0,
    recurrence_type: recurring ? 'yearly' : 'none',
  });
}

function addWorkingOverride(db: D1Mock, date: string, name: string) {
  db.exceptions.push({
    calendar_id: CAL_ID,
    exception_date: date,
    exception_type: 'working_day',
    exception_category: 'special_working_day',
    name,
    is_recurring: 0,
    recurrence_type: 'none',
  });
}

function addHalfDay(db: D1Mock, date: string, name: string) {
  db.exceptions.push({
    calendar_id: CAL_ID,
    exception_date: date,
    exception_type: 'half_day',
    exception_category: 'half_day',
    name,
    is_recurring: 0,
    recurrence_type: 'none',
  });
}

// ═══════════════════════════════════════════════════════════════════════════════
// TESTS
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 5.4: Calendar Calculation Engine', () => {
  let db: D1Mock;

  beforeEach(() => {
    db = new D1Mock();
  });

  // ─── resolveWorkingWeek ───────────────────────────────────────────────────

  describe('resolveWorkingWeek()', () => {
    it('returns a Map with 7 entries for a valid calendar', async () => {
      seed5DayWeek(db);
      const map = await resolveWorkingWeek(db as any, CAL_ID);
      expect(map.size).toBe(7);
    });

    it('correctly maps Mon-Fri as working for 5-day week', async () => {
      seed5DayWeek(db);
      const map = await resolveWorkingWeek(db as any, CAL_ID);
      expect(map.get(0)).toBe(false); // Sun
      expect(map.get(1)).toBe(true);  // Mon
      expect(map.get(5)).toBe(true);  // Fri
      expect(map.get(6)).toBe(false); // Sat
    });

    it('correctly maps Mon-Sat as working for 6-day week', async () => {
      seed6DayWeek(db);
      const map = await resolveWorkingWeek(db as any, CAL_ID);
      expect(map.get(0)).toBe(false); // Sun
      expect(map.get(6)).toBe(true);  // Sat working
    });

    it('returns empty map for non-existent calendar', async () => {
      const map = await resolveWorkingWeek(db as any, 'non-existent');
      expect(map.size).toBe(0);
    });
  });

  // ─── resolveExceptions ────────────────────────────────────────────────────

  describe('resolveExceptions()', () => {
    it('returns non-recurring exceptions within date range', async () => {
      addHoliday(db, '2026-01-26', 'Republic Day');
      addHoliday(db, '2026-08-15', 'Independence Day');
      const map = await resolveExceptions(db as any, CAL_ID, '2026-01-01', '2026-03-31');
      expect(map.size).toBe(1);
      expect(map.has('2026-01-26')).toBe(true);
    });

    it('resolves recurring exceptions for the correct year', async () => {
      addHoliday(db, '2025-01-26', 'Republic Day', true);
      const map = await resolveExceptions(db as any, CAL_ID, '2026-01-01', '2026-12-31');
      expect(map.has('2026-01-26')).toBe(true);
      expect(map.get('2026-01-26')!.is_recurring).toBe(true);
    });

    it('resolves recurring exceptions across multiple years', async () => {
      addHoliday(db, '2025-08-15', 'Independence Day', true);
      const map = await resolveExceptions(db as any, CAL_ID, '2026-01-01', '2028-12-31');
      expect(map.has('2026-08-15')).toBe(true);
      expect(map.has('2027-08-15')).toBe(true);
      expect(map.has('2028-08-15')).toBe(true);
    });

    it('skips Feb 29 recurring exception in non-leap year', async () => {
      addHoliday(db, '2024-02-29', 'Leap Day Holiday', true);
      const map = await resolveExceptions(db as any, CAL_ID, '2025-01-01', '2025-12-31');
      expect(map.has('2025-02-29')).toBe(false);
    });

    it('includes Feb 29 recurring exception in leap year', async () => {
      addHoliday(db, '2024-02-29', 'Leap Day Holiday', true);
      const map = await resolveExceptions(db as any, CAL_ID, '2028-01-01', '2028-12-31');
      expect(map.has('2028-02-29')).toBe(true);
    });

    it('non-recurring exception takes priority over recurring on same date', async () => {
      addHoliday(db, '2025-01-26', 'Republic Day', true); // recurring
      db.exceptions.push({
        calendar_id: CAL_ID,
        exception_date: '2026-01-26',
        exception_type: 'working_day',
        exception_category: 'special_working_day',
        name: 'Special Override',
        is_recurring: 0,
        recurrence_type: 'none',
      });
      const map = await resolveExceptions(db as any, CAL_ID, '2026-01-01', '2026-03-31');
      expect(map.get('2026-01-26')!.exception_type).toBe('working_day');
      expect(map.get('2026-01-26')!.name).toBe('Special Override');
    });

    it('returns empty map for range with no exceptions', async () => {
      addHoliday(db, '2026-12-25', 'Christmas');
      const map = await resolveExceptions(db as any, CAL_ID, '2026-01-01', '2026-06-30');
      expect(map.size).toBe(0);
    });
  });


  // ─── isWorkingDay ───────────────────────────────────────────────────────────

  describe('isWorkingDay()', () => {
    it('returns true for a normal weekday (Mon-Fri, 5-day week)', async () => {
      seed5DayWeek(db);
      // 2026-07-29 is a Wednesday
      const result = await isWorkingDay(db as any, CAL_ID, '2026-07-29');
      expect(result.success).toBe(true);
      expect(result.data!.is_working_day).toBe(true);
      expect(result.data!.reason).toBe('weekly_pattern');
    });

    it('returns false for Saturday in 5-day week', async () => {
      seed5DayWeek(db);
      // 2026-08-01 is Saturday
      const result = await isWorkingDay(db as any, CAL_ID, '2026-08-01');
      expect(result.success).toBe(true);
      expect(result.data!.is_working_day).toBe(false);
      expect(result.data!.reason).toBe('weekly_pattern');
    });

    it('returns true for Saturday in 6-day week', async () => {
      seed6DayWeek(db);
      const result = await isWorkingDay(db as any, CAL_ID, '2026-08-01');
      expect(result.success).toBe(true);
      expect(result.data!.is_working_day).toBe(true);
    });

    it('returns false for Sunday in both 5-day and 6-day week', async () => {
      seed6DayWeek(db);
      // 2026-08-02 is Sunday
      const result = await isWorkingDay(db as any, CAL_ID, '2026-08-02');
      expect(result.success).toBe(true);
      expect(result.data!.is_working_day).toBe(false);
    });

    it('returns false for a weekday marked as holiday', async () => {
      seed5DayWeek(db);
      addHoliday(db, '2026-01-26', 'Republic Day');
      // 2026-01-26 is Monday
      const result = await isWorkingDay(db as any, CAL_ID, '2026-01-26');
      expect(result.success).toBe(true);
      expect(result.data!.is_working_day).toBe(false);
      expect(result.data!.reason).toBe('exception_override');
      expect(result.data!.exception_type).toBe('holiday');
      expect(result.data!.exception_name).toBe('Republic Day');
    });

    it('returns true for a Saturday marked as special working day', async () => {
      seed5DayWeek(db);
      addWorkingOverride(db, '2026-08-01', 'Special Saturday');
      const result = await isWorkingDay(db as any, CAL_ID, '2026-08-01');
      expect(result.success).toBe(true);
      expect(result.data!.is_working_day).toBe(true);
      expect(result.data!.reason).toBe('exception_override');
      expect(result.data!.exception_type).toBe('working_day');
    });

    it('returns true for a half-day (treated as working in v1)', async () => {
      seed5DayWeek(db);
      addHalfDay(db, '2026-07-29', 'Half Day Wednesday');
      const result = await isWorkingDay(db as any, CAL_ID, '2026-07-29');
      expect(result.success).toBe(true);
      expect(result.data!.is_working_day).toBe(true);
      expect(result.data!.exception_type).toBe('half_day');
    });

    it('handles recurring holiday correctly', async () => {
      seed5DayWeek(db);
      addHoliday(db, '2025-08-15', 'Independence Day', true);
      // 2026-08-15 is Saturday (non-working anyway), let's use a date that is a weekday
      // 2027-08-15 is Sunday, 2028-08-15 is Tuesday
      const result = await isWorkingDay(db as any, CAL_ID, '2028-08-15');
      expect(result.success).toBe(true);
      expect(result.data!.is_working_day).toBe(false);
      expect(result.data!.reason).toBe('exception_override');
    });

    it('fails for invalid date format', async () => {
      seed5DayWeek(db);
      const result = await isWorkingDay(db as any, CAL_ID, '29-07-2026');
      expect(result.success).toBe(false);
      expect(result.error).toContain('Invalid date');
    });

    it('fails for impossible date', async () => {
      seed5DayWeek(db);
      const result = await isWorkingDay(db as any, CAL_ID, '2026-02-30');
      expect(result.success).toBe(false);
    });

    it('fails for non-existent calendar', async () => {
      const result = await isWorkingDay(db as any, 'non-existent', '2026-07-29');
      expect(result.success).toBe(false);
      expect(result.error).toContain('Calendar not found');
    });

    it('handles Feb 29 on a leap year correctly', async () => {
      seed5DayWeek(db);
      // 2028-02-29 is a Tuesday (leap year)
      const result = await isWorkingDay(db as any, CAL_ID, '2028-02-29');
      expect(result.success).toBe(true);
      expect(result.data!.is_working_day).toBe(true);
    });

    it('rejects Feb 29 on a non-leap year', async () => {
      seed5DayWeek(db);
      const result = await isWorkingDay(db as any, CAL_ID, '2026-02-29');
      expect(result.success).toBe(false);
    });
  });


  // ─── getNextWorkingDay ──────────────────────────────────────────────────────

  describe('getNextWorkingDay()', () => {
    it('returns same date if already a working day', async () => {
      seed5DayWeek(db);
      // 2026-07-29 Wednesday
      const result = await getNextWorkingDay(db as any, CAL_ID, '2026-07-29');
      expect(result.success).toBe(true);
      expect(result.data).toBe('2026-07-29');
    });

    it('skips Saturday and Sunday in 5-day week', async () => {
      seed5DayWeek(db);
      // 2026-08-01 Saturday → should return Monday 2026-08-03
      const result = await getNextWorkingDay(db as any, CAL_ID, '2026-08-01');
      expect(result.success).toBe(true);
      expect(result.data).toBe('2026-08-03');
    });

    it('skips Sunday only in 6-day week', async () => {
      seed6DayWeek(db);
      // 2026-08-02 Sunday → Monday 2026-08-03
      const result = await getNextWorkingDay(db as any, CAL_ID, '2026-08-02');
      expect(result.success).toBe(true);
      expect(result.data).toBe('2026-08-03');
    });

    it('returns Saturday in 6-day week', async () => {
      seed6DayWeek(db);
      // 2026-08-01 Saturday — is a working day in 6-day week
      const result = await getNextWorkingDay(db as any, CAL_ID, '2026-08-01');
      expect(result.success).toBe(true);
      expect(result.data).toBe('2026-08-01');
    });

    it('skips holiday on Monday, returns Tuesday', async () => {
      seed5DayWeek(db);
      addHoliday(db, '2026-08-03', 'Holiday Monday');
      // Starting from Saturday 2026-08-01 → skip Sat, Sun, Mon(holiday) → Tue 2026-08-04
      const result = await getNextWorkingDay(db as any, CAL_ID, '2026-08-01');
      expect(result.success).toBe(true);
      expect(result.data).toBe('2026-08-04');
    });

    it('skips multiple consecutive holidays', async () => {
      seed5DayWeek(db);
      addHoliday(db, '2026-08-03', 'Holiday 1');
      addHoliday(db, '2026-08-04', 'Holiday 2');
      addHoliday(db, '2026-08-05', 'Holiday 3');
      // Start on Saturday 2026-08-01 → skip Sat, Sun, Mon, Tue, Wed → Thu 2026-08-06
      const result = await getNextWorkingDay(db as any, CAL_ID, '2026-08-01');
      expect(result.success).toBe(true);
      expect(result.data).toBe('2026-08-06');
    });

    it('respects special working day override on Saturday', async () => {
      seed5DayWeek(db);
      addWorkingOverride(db, '2026-08-01', 'Working Saturday');
      // Saturday 2026-08-01 is now working
      const result = await getNextWorkingDay(db as any, CAL_ID, '2026-08-01');
      expect(result.success).toBe(true);
      expect(result.data).toBe('2026-08-01');
    });

    it('handles year boundary crossing', async () => {
      seed5DayWeek(db);
      addHoliday(db, '2026-12-31', 'NYE');
      addHoliday(db, '2027-01-01', 'New Year');
      // 2026-12-31 Thu (holiday), 2027-01-01 Fri (holiday), 2027-01-02 Sat, 2027-01-03 Sun, 2027-01-04 Mon
      // Actually: 2026-12-31 is Thursday, so starting there → skip Thu(holiday), Fri(holiday), Sat, Sun → Mon 2027-01-05
      // Wait: 2027-01-01 is Thursday. Let me re-check.
      // 2026-12-31 is Thursday. 2027-01-01 is Friday.
      // Start: 2026-12-31 (Thu holiday) → 2027-01-01 (Fri holiday) → 2027-01-02 (Sat off) → 2027-01-03 (Sun off) → 2027-01-05 Mon
      // Actually 2027-01-04 is Monday (since Jan 3 is Sun)... let me be precise:
      // Dec 31 2026 = Thu, Jan 1 = Fri, Jan 2 = Sat, Jan 3 = Sun, Jan 4 = Mon ← next working day
      // But wait, the test starts ON 2026-12-31 which is a holiday.
      const result = await getNextWorkingDay(db as any, CAL_ID, '2026-12-31');
      expect(result.success).toBe(true);
      // Dec 31 Thu(holiday) → Jan 1 Fri(holiday) → Jan 2 Sat(off) → Jan 3 Sun(off) → Jan 5 Mon
      // Correction: Jan 4 is Monday (3 days after Jan 1 Friday)
      // Thu(31) → Fri(1) → Sat(2) → Sun(3) → Mon(4) ← this should be working
      expect(result.data).toBe('2027-01-04');
    });

    it('fails for invalid date', async () => {
      seed5DayWeek(db);
      const result = await getNextWorkingDay(db as any, CAL_ID, 'not-a-date');
      expect(result.success).toBe(false);
    });

    it('fails for non-existent calendar', async () => {
      const result = await getNextWorkingDay(db as any, 'non-existent', '2026-07-29');
      expect(result.success).toBe(false);
    });
  });

  // ─── getPreviousWorkingDay ──────────────────────────────────────────────────

  describe('getPreviousWorkingDay()', () => {
    it('returns same date if already a working day', async () => {
      seed5DayWeek(db);
      const result = await getPreviousWorkingDay(db as any, CAL_ID, '2026-07-29');
      expect(result.success).toBe(true);
      expect(result.data).toBe('2026-07-29');
    });

    it('goes back from Sunday to Friday in 5-day week', async () => {
      seed5DayWeek(db);
      // 2026-08-02 Sunday → previous working day is Friday 2026-07-31
      const result = await getPreviousWorkingDay(db as any, CAL_ID, '2026-08-02');
      expect(result.success).toBe(true);
      expect(result.data).toBe('2026-07-31');
    });

    it('goes back from Sunday to Saturday in 6-day week', async () => {
      seed6DayWeek(db);
      // 2026-08-02 Sunday → previous working day is Saturday 2026-08-01
      const result = await getPreviousWorkingDay(db as any, CAL_ID, '2026-08-02');
      expect(result.success).toBe(true);
      expect(result.data).toBe('2026-08-01');
    });

    it('skips holiday going backward', async () => {
      seed5DayWeek(db);
      addHoliday(db, '2026-07-31', 'Friday Holiday');
      // 2026-08-02 Sunday → skip Sun, Sat, Fri(holiday) → Thu 2026-07-30
      const result = await getPreviousWorkingDay(db as any, CAL_ID, '2026-08-02');
      expect(result.success).toBe(true);
      expect(result.data).toBe('2026-07-30');
    });

    it('skips multiple holidays backward', async () => {
      seed5DayWeek(db);
      addHoliday(db, '2026-07-31', 'Holiday Fri');
      addHoliday(db, '2026-07-30', 'Holiday Thu');
      // 2026-08-02 Sun → Sat(off) → Fri(hol) → Thu(hol) → Wed 2026-07-29
      const result = await getPreviousWorkingDay(db as any, CAL_ID, '2026-08-02');
      expect(result.success).toBe(true);
      expect(result.data).toBe('2026-07-29');
    });

    it('respects special working day override on Saturday (backward)', async () => {
      seed5DayWeek(db);
      addWorkingOverride(db, '2026-08-01', 'Working Saturday');
      // 2026-08-02 Sunday → Sat (working override) → returns Saturday
      const result = await getPreviousWorkingDay(db as any, CAL_ID, '2026-08-02');
      expect(result.success).toBe(true);
      expect(result.data).toBe('2026-08-01');
    });

    it('handles year boundary backward', async () => {
      seed5DayWeek(db);
      addHoliday(db, '2027-01-01', 'New Year');
      // 2027-01-01 Fri(holiday) → previous = Thu 2026-12-31
      // Actually 2027-01-01 is Friday.
      const result = await getPreviousWorkingDay(db as any, CAL_ID, '2027-01-01');
      expect(result.success).toBe(true);
      expect(result.data).toBe('2026-12-31');
    });

    it('fails for invalid date', async () => {
      seed5DayWeek(db);
      const result = await getPreviousWorkingDay(db as any, CAL_ID, 'bad-date');
      expect(result.success).toBe(false);
    });
  });


  // ─── addWorkingDays ─────────────────────────────────────────────────────────

  describe('addWorkingDays()', () => {
    it('adds 1 working day within same week', async () => {
      seed5DayWeek(db);
      // 2026-07-29 Wed + 1 = Thu 2026-07-30
      const result = await addWorkingDays(db as any, CAL_ID, '2026-07-29', 1);
      expect(result.success).toBe(true);
      expect(result.data!.end_date).toBe('2026-07-30');
      expect(result.data!.working_days_added).toBe(1);
    });

    it('adds 5 working days (spans a weekend)', async () => {
      seed5DayWeek(db);
      // 2026-07-29 Wed + 5 working days = Thu, Fri, Mon, Tue, Wed = 2026-08-05
      const result = await addWorkingDays(db as any, CAL_ID, '2026-07-29', 5);
      expect(result.success).toBe(true);
      expect(result.data!.end_date).toBe('2026-08-05');
    });

    it('adds 5 working days in 6-day week (spans only Sunday)', async () => {
      seed6DayWeek(db);
      // 2026-07-29 Wed + 5 = Thu, Fri, Sat, Mon, Tue (skip Sun) = 2026-08-04
      // Wait: Wed(29) → Thu(30), Fri(31), Sat(Aug 1), Sun(2 off), Mon(3), Tue(4)
      // 5 working days: Thu(30), Fri(31), Sat(Aug 1), Mon(Aug 3), Tue(Aug 4) = Aug 4
      // Actually: Thu(30)=1, Fri(31)=2, Sat(Aug1)=3, Sun(Aug2)=skip, Mon(Aug3)=4, Tue(Aug4)=5
      const result = await addWorkingDays(db as any, CAL_ID, '2026-07-29', 5);
      expect(result.success).toBe(true);
      expect(result.data!.end_date).toBe('2026-08-04');
    });

    it('handles zero days when start is working day', async () => {
      seed5DayWeek(db);
      const result = await addWorkingDays(db as any, CAL_ID, '2026-07-29', 0);
      expect(result.success).toBe(true);
      expect(result.data!.end_date).toBe('2026-07-29');
      expect(result.data!.working_days_added).toBe(0);
    });

    it('handles zero days when start is Saturday (moves to next working)', async () => {
      seed5DayWeek(db);
      // 2026-08-01 Saturday → next working day = Monday 2026-08-03
      const result = await addWorkingDays(db as any, CAL_ID, '2026-08-01', 0);
      expect(result.success).toBe(true);
      expect(result.data!.end_date).toBe('2026-08-03');
    });

    it('skips a holiday in the middle', async () => {
      seed5DayWeek(db);
      addHoliday(db, '2026-07-30', 'Thursday Holiday');
      // 2026-07-29 Wed + 2 = skip Thu(holiday), Fri(1), Mon(2) = 2026-08-03
      // Wait: start=Wed, day1 = Thu (holiday, skip), next = Fri (1), Mon (2) = Mon Aug 3
      // Actually: we go forward from Wed. Thu is holiday → skip. Fri = 1st working day. Mon = 2nd. 
      const result = await addWorkingDays(db as any, CAL_ID, '2026-07-29', 2);
      expect(result.success).toBe(true);
      expect(result.data!.end_date).toBe('2026-08-03');
    });

    it('skips multiple consecutive holidays (plant shutdown)', async () => {
      seed5DayWeek(db);
      // Christmas week shutdown
      addHoliday(db, '2026-12-21', 'Shutdown Mon');
      addHoliday(db, '2026-12-22', 'Shutdown Tue');
      addHoliday(db, '2026-12-23', 'Shutdown Wed');
      addHoliday(db, '2026-12-24', 'Shutdown Thu');
      addHoliday(db, '2026-12-25', 'Shutdown Fri');
      // 2026-12-18 Fri + 1 working day = skip Sat, Sun, Mon-Fri (shutdown), next Mon 2026-12-28
      const result = await addWorkingDays(db as any, CAL_ID, '2026-12-18', 1);
      expect(result.success).toBe(true);
      expect(result.data!.end_date).toBe('2026-12-28');
    });

    it('handles special working Saturday correctly', async () => {
      seed5DayWeek(db);
      addWorkingOverride(db, '2026-08-01', 'Working Saturday');
      // 2026-07-31 Fri + 1 = Sat (now working due to override) = 2026-08-01
      const result = await addWorkingDays(db as any, CAL_ID, '2026-07-31', 1);
      expect(result.success).toBe(true);
      expect(result.data!.end_date).toBe('2026-08-01');
    });

    it('adds 10 working days (two weeks in 5-day week)', async () => {
      seed5DayWeek(db);
      // 2026-07-27 Mon + 10 = Tue..Fri(4) + Mon..Fri(9) + Mon(10) — wait
      // Mon(27) start. Day 1=Tue(28), 2=Wed(29), 3=Thu(30), 4=Fri(31), 5=Mon(Aug3), 6=Tue(4), 7=Wed(5), 8=Thu(6), 9=Fri(7), 10=Mon(10)
      const result = await addWorkingDays(db as any, CAL_ID, '2026-07-27', 10);
      expect(result.success).toBe(true);
      expect(result.data!.end_date).toBe('2026-08-10');
    });

    it('adds large number of working days (100)', async () => {
      seed5DayWeek(db);
      // 2026-01-05 Mon + 100 working days = 20 full weeks = Mon 2026-05-25
      // 5 working days per week × 20 weeks = 100 days. Start Mon Jan 5.
      // 20 weeks from Jan 5 = Jan 5 + 140 calendar days = May 25 (Mon)
      // Actually let's just verify it returns success and a reasonable date
      const result = await addWorkingDays(db as any, CAL_ID, '2026-01-05', 100);
      expect(result.success).toBe(true);
      expect(result.data!.end_date).toBe('2026-05-25');
      expect(result.data!.working_days_added).toBe(100);
    });

    it('handles half-day as working day', async () => {
      seed5DayWeek(db);
      addHalfDay(db, '2026-07-30', 'Half Day Thursday');
      // 2026-07-29 Wed + 1 = Thu (half day, counts as working) = 2026-07-30
      const result = await addWorkingDays(db as any, CAL_ID, '2026-07-29', 1);
      expect(result.success).toBe(true);
      expect(result.data!.end_date).toBe('2026-07-30');
    });

    it('handles year boundary (Dec → Jan)', async () => {
      seed5DayWeek(db);
      // 2026-12-31 is Thursday. +2 = Fri(Jan 1? No — 2027-01-01 is Fri)
      // Thu(31) + 1=Fri(Jan 1), +2=Mon(Jan 4)... wait, let me check.
      // Actually 2026-12-31 is Thursday. +1=Fri(Jan 2)... No.
      // 2026-12-31 is Thursday per calendar. Next day = 2027-01-01 Friday. +2 day = Monday Jan 5
      // Day1 = Fri(Jan 1), Day2 = Mon(Jan 5)? No, Sat/Sun in between.
      // Day1 = Jan 1 (Fri), Day2 = Jan 2 (Sat-OFF), Jan 3(Sun-OFF), Jan 5 (Mon) = Day2
      // Wait that's wrong. Jan 2 is Fri+1 = Sat. 
      // Dec 31 = Thu. Next: Jan 1 = Fri (day 1), Jan 2 = Sat (off), Jan 3 = Sun (off), Jan 5 = Mon (day 2)
      // Hmm Jan 4 is... Thu+3 = Sun? No. Let me just count:
      // Dec 31 Thu. Dec 31+1 = Jan 1 Fri. Jan 1+1 = Jan 2 Sat. Jan 2+1 = Jan 3 Sun. Jan 3+1 = Jan 4 Mon.
      // So: start=Dec31(Thu). Day1=Jan1(Fri). Day2=Jan2(Sat-off), Jan3(Sun-off), Jan4(Mon)=Day2? NO.
      // Day1 = Fri Jan 1. Sat, Sun off. Day2 = Mon Jan 5? No Jan 4 is Mon.
      // Dec 31 = Thursday. Jan 1 = Friday. Jan 2 = Saturday. Jan 3 = Sunday. Jan 4 = Monday.
      // start Thu Dec 31 → +1 → Fri Jan 1 (working) ✓ (day 1)
      // → +2 → Sat Jan 2 (off) → Sun Jan 3 (off) → Mon Jan 4 (working) ✓ (day 2)
      const result = await addWorkingDays(db as any, CAL_ID, '2026-12-31', 2);
      expect(result.success).toBe(true);
      // Dec 31 = Thu. Day 1 = Fri Jan 1. Day 2 = Sat(off), Sun(off), Mon Jan 4.
      // Actually: Dec 31 2026 is Thursday. Jan 1 Fri(1), Jan 2 Sat(off), Jan 3 Sun(off), Jan 4 Mon(2)
      expect(result.data!.end_date).toBe('2027-01-04');
    });

    it('handles month boundary', async () => {
      seed5DayWeek(db);
      // 2026-07-31 Fri + 1 = Mon 2026-08-03 (skip Sat, Sun)
      const result = await addWorkingDays(db as any, CAL_ID, '2026-07-31', 1);
      expect(result.success).toBe(true);
      expect(result.data!.end_date).toBe('2026-08-03');
    });

    it('rejects negative days', async () => {
      seed5DayWeek(db);
      const result = await addWorkingDays(db as any, CAL_ID, '2026-07-29', -1);
      expect(result.success).toBe(false);
      expect(result.error).toContain('non-negative');
    });

    it('rejects non-integer days', async () => {
      seed5DayWeek(db);
      const result = await addWorkingDays(db as any, CAL_ID, '2026-07-29', 2.5);
      expect(result.success).toBe(false);
    });

    it('rejects invalid date', async () => {
      seed5DayWeek(db);
      const result = await addWorkingDays(db as any, CAL_ID, '2026-13-01', 5);
      expect(result.success).toBe(false);
    });

    it('fails for non-existent calendar', async () => {
      const result = await addWorkingDays(db as any, 'non-existent', '2026-07-29', 5);
      expect(result.success).toBe(false);
    });

    it('handles recurring holiday in future year', async () => {
      seed5DayWeek(db);
      addHoliday(db, '2025-08-15', 'Independence Day', true);
      // 2027-08-15 is Sunday (off anyway), but 2028-08-15 is Tuesday
      // 2028-08-14 Mon + 1 = skip Tue(holiday) → Wed Aug 16
      const result = await addWorkingDays(db as any, CAL_ID, '2028-08-14', 1);
      expect(result.success).toBe(true);
      expect(result.data!.end_date).toBe('2028-08-16');
    });

    it('returns calendar_days_spanned correctly', async () => {
      seed5DayWeek(db);
      // Wed Jul 29 + 5 working = Wed Aug 5 = 7 calendar days
      const result = await addWorkingDays(db as any, CAL_ID, '2026-07-29', 5);
      expect(result.success).toBe(true);
      expect(result.data!.calendar_days_spanned).toBe(7);
    });
  });


  // ─── subtractWorkingDays ────────────────────────────────────────────────────

  describe('subtractWorkingDays()', () => {
    it('subtracts 1 working day within same week', async () => {
      seed5DayWeek(db);
      // 2026-07-30 Thu - 1 = Wed 2026-07-29
      const result = await subtractWorkingDays(db as any, CAL_ID, '2026-07-30', 1);
      expect(result.success).toBe(true);
      expect(result.data!.end_date).toBe('2026-07-29');
      expect(result.data!.working_days_added).toBe(-1);
    });

    it('subtracts across a weekend', async () => {
      seed5DayWeek(db);
      // 2026-08-03 Mon - 1 = Fri 2026-07-31 (skip Sat, Sun)
      const result = await subtractWorkingDays(db as any, CAL_ID, '2026-08-03', 1);
      expect(result.success).toBe(true);
      expect(result.data!.end_date).toBe('2026-07-31');
    });

    it('subtracts 5 working days (spans a weekend)', async () => {
      seed5DayWeek(db);
      // 2026-08-05 Wed - 5 = Tue(4), Mon(3), Fri(2), Thu(1), Wed(0)
      // Working backward from Wed Aug 5: Tue(Aug4)=1, Mon(Aug3)=2, Sun/Sat skip, Fri(Jul31)=3, Thu(Jul30)=4, Wed(Jul29)=5
      const result = await subtractWorkingDays(db as any, CAL_ID, '2026-08-05', 5);
      expect(result.success).toBe(true);
      expect(result.data!.end_date).toBe('2026-07-29');
    });

    it('handles zero days when start is working', async () => {
      seed5DayWeek(db);
      const result = await subtractWorkingDays(db as any, CAL_ID, '2026-07-29', 0);
      expect(result.success).toBe(true);
      expect(result.data!.end_date).toBe('2026-07-29');
    });

    it('handles zero days when start is Saturday', async () => {
      seed5DayWeek(db);
      // 2026-08-01 Saturday → previous working day = Fri 2026-07-31
      const result = await subtractWorkingDays(db as any, CAL_ID, '2026-08-01', 0);
      expect(result.success).toBe(true);
      expect(result.data!.end_date).toBe('2026-07-31');
    });

    it('skips holiday going backward', async () => {
      seed5DayWeek(db);
      addHoliday(db, '2026-07-31', 'Friday Holiday');
      // 2026-08-03 Mon - 1 = skip Sat, Sun, Fri(holiday) → Thu Jul 30
      const result = await subtractWorkingDays(db as any, CAL_ID, '2026-08-03', 1);
      expect(result.success).toBe(true);
      expect(result.data!.end_date).toBe('2026-07-30');
    });

    it('handles month boundary backward', async () => {
      seed5DayWeek(db);
      // 2026-08-03 Mon - 3 = Fri(Jul31)=1, Thu(Jul30)=2, Wed(Jul29)=3
      const result = await subtractWorkingDays(db as any, CAL_ID, '2026-08-03', 3);
      expect(result.success).toBe(true);
      expect(result.data!.end_date).toBe('2026-07-29');
    });

    it('handles year boundary backward', async () => {
      seed5DayWeek(db);
      // 2027-01-02 Fri - 1 = Thu 2027-01-01... wait, Jan 1 is Thursday? 
      // 2027-01-01 is Friday. So 2027-01-02 is Saturday.
      // Let's use 2027-01-04 Mon - 2 = Fri(Jan 2)? No, Jan 2 is Sat. 
      // 2027-01-01=Fri. Jan 2=Sat. Jan 3=Sun. Jan 4=Mon. Jan 5=Tue.
      // 2027-01-05 Tue - 2 = Mon(Jan4)=1, Fri(Jan1)=2
      const result = await subtractWorkingDays(db as any, CAL_ID, '2027-01-05', 2);
      expect(result.success).toBe(true);
      expect(result.data!.end_date).toBe('2027-01-01');
    });

    it('rejects negative days', async () => {
      seed5DayWeek(db);
      const result = await subtractWorkingDays(db as any, CAL_ID, '2026-07-29', -1);
      expect(result.success).toBe(false);
    });

    it('rejects non-integer days', async () => {
      seed5DayWeek(db);
      const result = await subtractWorkingDays(db as any, CAL_ID, '2026-07-29', 1.5);
      expect(result.success).toBe(false);
    });

    it('rejects invalid date', async () => {
      seed5DayWeek(db);
      const result = await subtractWorkingDays(db as any, CAL_ID, 'invalid', 5);
      expect(result.success).toBe(false);
    });

    it('handles recurring holiday backward', async () => {
      seed5DayWeek(db);
      addHoliday(db, '2025-01-26', 'Republic Day', true);
      // 2026-01-27 Tue - 1 = Mon(26) is holiday (recurring) → Fri Jan 23
      const result = await subtractWorkingDays(db as any, CAL_ID, '2026-01-27', 1);
      expect(result.success).toBe(true);
      expect(result.data!.end_date).toBe('2026-01-23');
    });

    it('subtracts large number (50 working days)', async () => {
      seed5DayWeek(db);
      // 2026-07-29 Wed - 50 working days = 10 weeks back = Wed 2026-05-20
      // 10 weeks × 5 = 50. 70 calendar days back from Jul 29 = May 20.
      const result = await subtractWorkingDays(db as any, CAL_ID, '2026-07-29', 50);
      expect(result.success).toBe(true);
      expect(result.data!.end_date).toBe('2026-05-20');
    });
  });


  // ─── countWorkingDays ───────────────────────────────────────────────────────

  describe('countWorkingDays()', () => {
    it('counts working days in a single week (Mon-Fri)', async () => {
      seed5DayWeek(db);
      // Mon Jul 27 to Fri Jul 31 = 5 working days
      const result = await countWorkingDays(db as any, CAL_ID, '2026-07-27', '2026-07-31');
      expect(result.success).toBe(true);
      expect(result.data!.working_days).toBe(5);
      expect(result.data!.calendar_days).toBe(5);
      expect(result.data!.non_working_days).toBe(0);
    });

    it('counts working days spanning a weekend (5-day week)', async () => {
      seed5DayWeek(db);
      // Wed Jul 29 to Wed Aug 5 = 8 calendar days, 6 working (Wed-Fri + Mon-Wed)
      // Jul 29(Wed), 30(Thu), 31(Fri), Aug 1(Sat-off), 2(Sun-off), 3(Mon), 4(Tue), 5(Wed)
      // Working: Wed,Thu,Fri,Mon,Tue,Wed = 6
      const result = await countWorkingDays(db as any, CAL_ID, '2026-07-29', '2026-08-05');
      expect(result.success).toBe(true);
      expect(result.data!.working_days).toBe(6);
      expect(result.data!.calendar_days).toBe(8);
      expect(result.data!.non_working_days).toBe(2);
    });

    it('counts working days spanning a weekend (6-day week)', async () => {
      seed6DayWeek(db);
      // Wed Jul 29 to Wed Aug 5 = 8 calendar days, 7 working (all except Sun Aug 2)
      const result = await countWorkingDays(db as any, CAL_ID, '2026-07-29', '2026-08-05');
      expect(result.success).toBe(true);
      expect(result.data!.working_days).toBe(7);
      expect(result.data!.non_working_days).toBe(1);
    });

    it('handles same start and end date (working day)', async () => {
      seed5DayWeek(db);
      const result = await countWorkingDays(db as any, CAL_ID, '2026-07-29', '2026-07-29');
      expect(result.success).toBe(true);
      expect(result.data!.working_days).toBe(1);
      expect(result.data!.calendar_days).toBe(1);
    });

    it('handles same start and end date (non-working day)', async () => {
      seed5DayWeek(db);
      // 2026-08-01 Saturday
      const result = await countWorkingDays(db as any, CAL_ID, '2026-08-01', '2026-08-01');
      expect(result.success).toBe(true);
      expect(result.data!.working_days).toBe(0);
      expect(result.data!.calendar_days).toBe(1);
    });

    it('excludes holidays from count', async () => {
      seed5DayWeek(db);
      addHoliday(db, '2026-07-30', 'Thursday Holiday');
      // Mon-Fri with Thu as holiday: Mon, Tue, Wed, [Thu-hol], Fri = 4 working
      const result = await countWorkingDays(db as any, CAL_ID, '2026-07-27', '2026-07-31');
      expect(result.success).toBe(true);
      expect(result.data!.working_days).toBe(4);
    });

    it('includes special working day override in count', async () => {
      seed5DayWeek(db);
      addWorkingOverride(db, '2026-08-01', 'Working Saturday');
      // Wed Jul 29 to Sat Aug 1 = 4 calendar days. Wed, Thu, Fri, Sat(working) = 4 working
      const result = await countWorkingDays(db as any, CAL_ID, '2026-07-29', '2026-08-01');
      expect(result.success).toBe(true);
      expect(result.data!.working_days).toBe(4);
    });

    it('handles half-day as working day in count', async () => {
      seed5DayWeek(db);
      addHalfDay(db, '2026-07-30', 'Half Day');
      // Mon-Fri: Mon, Tue, Wed, Thu(half=working), Fri = 5
      const result = await countWorkingDays(db as any, CAL_ID, '2026-07-27', '2026-07-31');
      expect(result.success).toBe(true);
      expect(result.data!.working_days).toBe(5);
    });

    it('handles range entirely within non-working days', async () => {
      seed5DayWeek(db);
      // Saturday to Sunday
      const result = await countWorkingDays(db as any, CAL_ID, '2026-08-01', '2026-08-02');
      expect(result.success).toBe(true);
      expect(result.data!.working_days).toBe(0);
      expect(result.data!.non_working_days).toBe(2);
    });

    it('counts a full month correctly (Jul 2026)', async () => {
      seed5DayWeek(db);
      // July 2026: starts Wed, ends Fri. 
      // Weekdays in July 2026: need to count Mon-Fri days
      // Jul 1=Wed, 2=Thu, 3=Fri, 4=Sat, 5=Sun, 6=Mon...
      // Full weeks: Jul 6-10, 13-17, 20-24, 27-31 = 4×5 = 20
      // Partial start: Jul 1(Wed), 2(Thu), 3(Fri) = 3
      // Total: 23 working days
      const result = await countWorkingDays(db as any, CAL_ID, '2026-07-01', '2026-07-31');
      expect(result.success).toBe(true);
      expect(result.data!.working_days).toBe(23);
      expect(result.data!.calendar_days).toBe(31);
    });

    it('counts with multiple holidays in range', async () => {
      seed5DayWeek(db);
      addHoliday(db, '2026-07-29', 'Holiday 1');
      addHoliday(db, '2026-07-30', 'Holiday 2');
      addHoliday(db, '2026-07-31', 'Holiday 3');
      // Mon Jul 27 to Fri Jul 31: Mon(27), Tue(28), Wed(hol), Thu(hol), Fri(hol) = 2 working
      const result = await countWorkingDays(db as any, CAL_ID, '2026-07-27', '2026-07-31');
      expect(result.success).toBe(true);
      expect(result.data!.working_days).toBe(2);
    });

    it('handles recurring holiday in count', async () => {
      seed5DayWeek(db);
      addHoliday(db, '2025-08-15', 'Independence Day', true);
      // Count Aug 2028 (Aug 15 is Tuesday in 2028)
      // Aug 14(Mon) to Aug 16(Wed): Mon(14)=working, Tue(15)=holiday, Wed(16)=working = 2
      const result = await countWorkingDays(db as any, CAL_ID, '2028-08-14', '2028-08-16');
      expect(result.success).toBe(true);
      expect(result.data!.working_days).toBe(2);
    });

    it('handles large range (full year)', async () => {
      seed5DayWeek(db);
      // 2026 full year: 365 days, 52 weeks × 2 weekend days = 104 non-working
      // But 2026 starts on Thursday (Jan 1 = Thu).
      // Working days in 2026 with 5-day week, no holidays: 261
      const result = await countWorkingDays(db as any, CAL_ID, '2026-01-01', '2026-12-31');
      expect(result.success).toBe(true);
      expect(result.data!.working_days).toBe(261);
      expect(result.data!.calendar_days).toBe(365);
    });

    it('handles leap year correctly', async () => {
      seed5DayWeek(db);
      // Feb 2028 (leap year): 29 days
      // Feb 1 2028 = Tuesday. 
      // Working days: count Mon-Fri in Feb 2028.
      // Feb 1(Tue) to Feb 29(Tue): 4 full weeks (Feb 7-11, 14-18, 21-25, 28-29+1-4 next)
      // Actually: weeks with 5 working days: Feb 2-6(Mon-Fri partial: Tue-Fri=4? No, Feb 2=Wed)
      // Feb 1 = Tue. Feb 2 = Wed... Let me just trust the engine here.
      // Feb 2028: Tue(1), Wed(2), Thu(3), Fri(4), Sat(5), Sun(6), Mon(7)...
      // Week 1: Tue-Fri = 4 working
      // Weeks 2-4: Mon-Fri = 5×3 = 15
      // Week 5: Feb 28=Mon, 29=Tue = 2 working
      // Total: 4 + 15 + 2 = 21
      const result = await countWorkingDays(db as any, CAL_ID, '2028-02-01', '2028-02-29');
      expect(result.success).toBe(true);
      expect(result.data!.working_days).toBe(21);
    });

    it('rejects start date after end date', async () => {
      seed5DayWeek(db);
      const result = await countWorkingDays(db as any, CAL_ID, '2026-08-01', '2026-07-01');
      expect(result.success).toBe(false);
      expect(result.error).toContain('Start date must be on or before');
    });

    it('rejects invalid start date', async () => {
      seed5DayWeek(db);
      const result = await countWorkingDays(db as any, CAL_ID, 'bad', '2026-07-31');
      expect(result.success).toBe(false);
    });

    it('rejects invalid end date', async () => {
      seed5DayWeek(db);
      const result = await countWorkingDays(db as any, CAL_ID, '2026-07-01', 'bad');
      expect(result.success).toBe(false);
    });

    it('fails for non-existent calendar', async () => {
      const result = await countWorkingDays(db as any, 'non-existent', '2026-07-01', '2026-07-31');
      expect(result.success).toBe(false);
    });

    it('holiday on weekend does not double-count as non-working', async () => {
      seed5DayWeek(db);
      addHoliday(db, '2026-08-01', 'Holiday on Saturday');
      // Sat is already non-working, holiday on Saturday should not reduce working days
      // Mon Jul 27 to Sun Aug 2: Mon,Tue,Wed,Thu,Fri = 5 working. Sat(off+holiday), Sun(off)
      const result = await countWorkingDays(db as any, CAL_ID, '2026-07-27', '2026-08-02');
      expect(result.success).toBe(true);
      expect(result.data!.working_days).toBe(5);
      expect(result.data!.non_working_days).toBe(2);
    });
  });


  // ─── Integration & Edge Cases ───────────────────────────────────────────────

  describe('Integration & Edge Cases', () => {
    it('addWorkingDays and subtractWorkingDays are inverse operations', async () => {
      seed5DayWeek(db);
      // Add 7 working days then subtract 7 → should return to original
      const addResult = await addWorkingDays(db as any, CAL_ID, '2026-07-29', 7);
      expect(addResult.success).toBe(true);
      const subResult = await subtractWorkingDays(db as any, CAL_ID, addResult.data!.end_date, 7);
      expect(subResult.success).toBe(true);
      expect(subResult.data!.end_date).toBe('2026-07-29');
    });

    it('addWorkingDays result matches countWorkingDays', async () => {
      seed5DayWeek(db);
      // Add 10 working days from Jul 29
      const addResult = await addWorkingDays(db as any, CAL_ID, '2026-07-29', 10);
      expect(addResult.success).toBe(true);
      // Count from Jul 30 to end date should be 10
      const countResult = await countWorkingDays(db as any, CAL_ID, '2026-07-30', addResult.data!.end_date);
      expect(countResult.success).toBe(true);
      expect(countResult.data!.working_days).toBe(10);
    });

    it('getNextWorkingDay on a working day is identity', async () => {
      seed5DayWeek(db);
      const result = await getNextWorkingDay(db as any, CAL_ID, '2026-07-29');
      expect(result.data).toBe('2026-07-29');
    });

    it('getPreviousWorkingDay on a working day is identity', async () => {
      seed5DayWeek(db);
      const result = await getPreviousWorkingDay(db as any, CAL_ID, '2026-07-29');
      expect(result.data).toBe('2026-07-29');
    });

    it('handles week with only 1 working day (Sunday only)', async () => {
      // Custom: only Sunday is working
      db.workingDays = [
        { calendar_id: CAL_ID, weekday: 0, is_working_day: 1 }, // Sun ON
        { calendar_id: CAL_ID, weekday: 1, is_working_day: 0 },
        { calendar_id: CAL_ID, weekday: 2, is_working_day: 0 },
        { calendar_id: CAL_ID, weekday: 3, is_working_day: 0 },
        { calendar_id: CAL_ID, weekday: 4, is_working_day: 0 },
        { calendar_id: CAL_ID, weekday: 5, is_working_day: 0 },
        { calendar_id: CAL_ID, weekday: 6, is_working_day: 0 },
      ];
      // 2026-08-02 Sun is working. Add 2 working days → next Sun Aug 9, then Sun Aug 16
      const result = await addWorkingDays(db as any, CAL_ID, '2026-08-02', 2);
      expect(result.success).toBe(true);
      expect(result.data!.end_date).toBe('2026-08-16');
    });

    it('countWorkingDays with all days as holidays returns 0', async () => {
      seed5DayWeek(db);
      // Make Mon-Fri all holidays
      addHoliday(db, '2026-07-27', 'H1');
      addHoliday(db, '2026-07-28', 'H2');
      addHoliday(db, '2026-07-29', 'H3');
      addHoliday(db, '2026-07-30', 'H4');
      addHoliday(db, '2026-07-31', 'H5');
      const result = await countWorkingDays(db as any, CAL_ID, '2026-07-27', '2026-08-02');
      expect(result.success).toBe(true);
      expect(result.data!.working_days).toBe(0);
    });

    it('handles consecutive non-working days (5+ holidays in a row)', async () => {
      seed5DayWeek(db);
      // Two weeks of holidays (Mon-Fri both weeks)
      for (let d = 27; d <= 31; d++) addHoliday(db, `2026-07-${d}`, `H-Jul${d}`);
      addHoliday(db, '2026-08-03', 'H-Aug3');
      addHoliday(db, '2026-08-04', 'H-Aug4');
      addHoliday(db, '2026-08-05', 'H-Aug5');
      addHoliday(db, '2026-08-06', 'H-Aug6');
      addHoliday(db, '2026-08-07', 'H-Aug7');
      // getNextWorkingDay from Jul 27 should skip 2 full weeks + 2 weekends → Mon Aug 10
      const result = await getNextWorkingDay(db as any, CAL_ID, '2026-07-27');
      expect(result.success).toBe(true);
      expect(result.data).toBe('2026-08-10');
    });

    it('add 0 days from Sunday returns Monday', async () => {
      seed5DayWeek(db);
      // 2026-08-02 Sunday → next working day = Mon Aug 3
      const result = await addWorkingDays(db as any, CAL_ID, '2026-08-02', 0);
      expect(result.success).toBe(true);
      expect(result.data!.end_date).toBe('2026-08-03');
    });

    it('subtract 0 days from Sunday returns Friday', async () => {
      seed5DayWeek(db);
      // 2026-08-02 Sunday → previous working day = Fri Jul 31
      const result = await subtractWorkingDays(db as any, CAL_ID, '2026-08-02', 0);
      expect(result.success).toBe(true);
      expect(result.data!.end_date).toBe('2026-07-31');
    });

    it('addWorkingDays with holiday that falls on weekend is ignored', async () => {
      seed5DayWeek(db);
      addHoliday(db, '2026-08-01', 'Saturday Holiday');
      // Adding 1 from Friday Jul 31 → should skip Sat (off anyway + holiday), Sun → Mon Aug 3
      const result = await addWorkingDays(db as any, CAL_ID, '2026-07-31', 1);
      expect(result.success).toBe(true);
      expect(result.data!.end_date).toBe('2026-08-03');
    });

    it('handles multiple calendars independently', async () => {
      const CAL_ID_2 = 'cal-002';
      // Calendar 1: 5-day week
      seed5DayWeek(db);
      // Calendar 2: 6-day week
      db.workingDays.push(
        { calendar_id: CAL_ID_2, weekday: 0, is_working_day: 0 },
        { calendar_id: CAL_ID_2, weekday: 1, is_working_day: 1 },
        { calendar_id: CAL_ID_2, weekday: 2, is_working_day: 1 },
        { calendar_id: CAL_ID_2, weekday: 3, is_working_day: 1 },
        { calendar_id: CAL_ID_2, weekday: 4, is_working_day: 1 },
        { calendar_id: CAL_ID_2, weekday: 5, is_working_day: 1 },
        { calendar_id: CAL_ID_2, weekday: 6, is_working_day: 1 },
      );
      // Same date, Saturday Aug 1
      const r1 = await isWorkingDay(db as any, CAL_ID, '2026-08-01');
      const r2 = await isWorkingDay(db as any, CAL_ID_2, '2026-08-01');
      expect(r1.data!.is_working_day).toBe(false); // 5-day
      expect(r2.data!.is_working_day).toBe(true);  // 6-day
    });

    it('Diwali spanning multiple dates with recurring exceptions', async () => {
      seed5DayWeek(db);
      addHoliday(db, '2025-10-20', 'Diwali Day 1', true);
      addHoliday(db, '2025-10-21', 'Diwali Day 2', true);
      addHoliday(db, '2025-10-22', 'Diwali Day 3', true);
      // Oct 20 2026 = Tuesday, Oct 21 = Wed, Oct 22 = Thu, Oct 23 = Fri, Oct 24 = Sat(off)
      // Holidays: Tue(20), Wed(21), Thu(22). Working: Fri(23). Sat(24) off by pattern.
      // Total working = 1
      const result = await countWorkingDays(db as any, CAL_ID, '2026-10-20', '2026-10-24');
      expect(result.success).toBe(true);
      expect(result.data!.working_days).toBe(1);
    });
  });
});
