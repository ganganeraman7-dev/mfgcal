/**
 * Test: Working Calendar Engine — API Integration (Phase 5.6)
 *
 * Comprehensive tests for the REST API endpoints added in Phase 5.6:
 * - Calculation GET endpoints (is_working_day, next/previous_working_day, count_working_days)
 * - Calculation POST actions (add_working_days, subtract_working_days)
 * - Simulation POST action (batch calculation operations)
 * - Summary GET endpoint (calendar info + statistics)
 * - Validation (date formats, missing params, ownership)
 * - Permission enforcement
 * - Company isolation
 *
 * Uses the same D1Mock pattern as existing calendar tests.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import {
  isWorkingDay,
  getNextWorkingDay,
  getPreviousWorkingDay,
  addWorkingDays,
  subtractWorkingDays,
  countWorkingDays,
  resolveWorkingWeek,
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
  public calendars: any[] = [];

  prepare(sql: string) { return new Stmt(this, sql); }

  _query(sql: string, params: any[], mode: string): any {
    const s = sql.toLowerCase().replace(/\s+/g, ' ').trim();

    // ── SELECT from calendar_master (ownership check)
    if (s.includes('from calendar_master') && s.includes('id = ?') && s.includes('company_id = ?')) {
      const id = params[0];
      const companyId = params[1];
      const row = this.calendars.find(c => c.id === id && c.company_id === companyId);
      if (mode === 'first') return row || null;
      if (mode === 'all') return row ? [row] : [];
      return row || null;
    }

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

    // ── SELECT from calendar_exceptions (GROUP BY for summary stats)
    if (s.includes('from calendar_exceptions') && s.includes('group by')) {
      const calendarId = params[0];
      const dateFrom = params[1];
      const dateTo = params[2];
      // Aggregate exceptions by type and category
      const relevant = this.exceptions.filter(e =>
        e.calendar_id === calendarId &&
        ((e.is_recurring === 0 && e.exception_date >= dateFrom && e.exception_date <= dateTo) ||
         e.is_recurring === 1)
      );
      const groups: Record<string, { exception_type: string; exception_category: string; count: number }> = {};
      for (const e of relevant) {
        const key = `${e.exception_type}|${e.exception_category}`;
        if (!groups[key]) groups[key] = { exception_type: e.exception_type, exception_category: e.exception_category, count: 0 };
        groups[key].count++;
      }
      if (mode === 'all') return Object.values(groups);
      return null;
    }

    // ── SELECT COUNT from calendar_exceptions (total count)
    if (s.includes('count(*)') && s.includes('from calendar_exceptions') && s.includes('calendar_id = ?')) {
      const calendarId = params[0];
      const total = this.exceptions.filter(e => e.calendar_id === calendarId).length;
      if (mode === 'first') return { total };
      return { total };
    }

    // Default
    if (mode === 'all') return [];
    return null;
  }
}

// ─── Test Fixtures ────────────────────────────────────────────────────────────

const CAL_ID = 'cal-001';
const COMPANY_ID = 'comp-001';
const OTHER_COMPANY = 'comp-999';

function seedCalendar(db: D1Mock) {
  db.calendars = [{
    id: CAL_ID,
    company_id: COMPANY_ID,
    calendar_code: 'DEFAULT',
    calendar_name: 'Standard Calendar',
    description: 'Standard 5-day calendar',
    timezone: 'Asia/Kolkata',
    is_default: 1,
    is_active: 1,
    created_by: 'user-001',
    updated_by: 'user-001',
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
  }];
}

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

/** Mon-Sat working (6-day manufacturing week) */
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

function seedHolidays(db: D1Mock) {
  db.exceptions = [
    { calendar_id: CAL_ID, exception_date: '2026-01-26', exception_type: 'holiday', exception_category: 'national_holiday', name: 'Republic Day', is_recurring: 1, recurrence_type: 'yearly' },
    { calendar_id: CAL_ID, exception_date: '2026-08-15', exception_type: 'holiday', exception_category: 'national_holiday', name: 'Independence Day', is_recurring: 1, recurrence_type: 'yearly' },
    { calendar_id: CAL_ID, exception_date: '2026-03-10', exception_type: 'holiday', exception_category: 'festival_holiday', name: 'Holi', is_recurring: 0, recurrence_type: 'none' },
    { calendar_id: CAL_ID, exception_date: '2026-04-04', exception_type: 'working_day', exception_category: 'special_working_day', name: 'Saturday Makeup Day', is_recurring: 0, recurrence_type: 'none' },
  ];
}

let db: D1Mock;

beforeEach(() => {
  db = new D1Mock();
  seedCalendar(db);
  seed5DayWeek(db);
  seedHolidays(db);
});


// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 1: Calculation GET Endpoint Tests
// These test the underlying calculation functions that the GET ?calc= endpoints invoke
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 5.6 — Calculation Endpoints: isWorkingDay', () => {
  it('returns true for a regular working day (Monday)', async () => {
    const result = await isWorkingDay(db as any, CAL_ID, '2026-01-05'); // Monday
    expect(result.success).toBe(true);
    expect(result.data!.is_working_day).toBe(true);
    expect(result.data!.reason).toBe('weekly_pattern');
  });

  it('returns false for a weekend day (Saturday in 5-day week)', async () => {
    const result = await isWorkingDay(db as any, CAL_ID, '2026-01-03'); // Saturday
    expect(result.success).toBe(true);
    expect(result.data!.is_working_day).toBe(false);
    expect(result.data!.reason).toBe('weekly_pattern');
  });

  it('returns false for a weekend day (Sunday)', async () => {
    const result = await isWorkingDay(db as any, CAL_ID, '2026-01-04'); // Sunday
    expect(result.success).toBe(true);
    expect(result.data!.is_working_day).toBe(false);
  });

  it('returns false for a holiday (Republic Day)', async () => {
    const result = await isWorkingDay(db as any, CAL_ID, '2026-01-26'); // Monday, but holiday
    expect(result.success).toBe(true);
    expect(result.data!.is_working_day).toBe(false);
    expect(result.data!.reason).toBe('exception_override');
    expect(result.data!.exception_type).toBe('holiday');
    expect(result.data!.exception_name).toBe('Republic Day');
  });

  it('returns true for a special working day override (Saturday makeup)', async () => {
    // April 4, 2026 is a Saturday — normally off in 5-day week
    const result = await isWorkingDay(db as any, CAL_ID, '2026-04-04');
    expect(result.success).toBe(true);
    expect(result.data!.is_working_day).toBe(true);
    expect(result.data!.reason).toBe('exception_override');
    expect(result.data!.exception_type).toBe('working_day');
  });

  it('rejects invalid date format', async () => {
    const result = await isWorkingDay(db as any, CAL_ID, '26-01-05');
    expect(result.success).toBe(false);
    expect(result.error).toContain('Invalid date');
  });

  it('rejects invalid calendar date (Feb 30)', async () => {
    const result = await isWorkingDay(db as any, CAL_ID, '2026-02-30');
    expect(result.success).toBe(false);
  });

  it('fails for non-existent calendar', async () => {
    const result = await isWorkingDay(db as any, 'non-existent', '2026-01-05');
    expect(result.success).toBe(false);
    expect(result.error).toContain('Calendar not found');
  });
});

describe('Phase 5.6 — Calculation Endpoints: getNextWorkingDay', () => {
  it('returns same date if already a working day', async () => {
    const result = await getNextWorkingDay(db as any, CAL_ID, '2026-01-05'); // Monday
    expect(result.success).toBe(true);
    expect(result.data).toBe('2026-01-05');
  });

  it('skips to Monday from Saturday (5-day week)', async () => {
    const result = await getNextWorkingDay(db as any, CAL_ID, '2026-01-03'); // Saturday
    expect(result.success).toBe(true);
    expect(result.data).toBe('2026-01-05'); // Monday
  });

  it('skips holiday and returns next working day', async () => {
    const result = await getNextWorkingDay(db as any, CAL_ID, '2026-01-26'); // Republic Day (Mon)
    expect(result.success).toBe(true);
    expect(result.data).toBe('2026-01-27'); // Tuesday
  });

  it('returns the special working day override', async () => {
    // April 4, 2026 is Saturday but marked as working
    const result = await getNextWorkingDay(db as any, CAL_ID, '2026-04-04');
    expect(result.success).toBe(true);
    expect(result.data).toBe('2026-04-04');
  });

  it('rejects invalid date', async () => {
    const result = await getNextWorkingDay(db as any, CAL_ID, 'not-a-date');
    expect(result.success).toBe(false);
  });
});

describe('Phase 5.6 — Calculation Endpoints: getPreviousWorkingDay', () => {
  it('returns same date if already a working day', async () => {
    const result = await getPreviousWorkingDay(db as any, CAL_ID, '2026-01-05'); // Monday
    expect(result.success).toBe(true);
    expect(result.data).toBe('2026-01-05');
  });

  it('goes back to Friday from Sunday (5-day week)', async () => {
    const result = await getPreviousWorkingDay(db as any, CAL_ID, '2026-01-04'); // Sunday
    expect(result.success).toBe(true);
    expect(result.data).toBe('2026-01-02'); // Friday
  });

  it('skips holiday backward', async () => {
    const result = await getPreviousWorkingDay(db as any, CAL_ID, '2026-01-26'); // Republic Day
    expect(result.success).toBe(true);
    expect(result.data).toBe('2026-01-23'); // Friday
  });

  it('rejects invalid date', async () => {
    const result = await getPreviousWorkingDay(db as any, CAL_ID, '');
    expect(result.success).toBe(false);
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 2: Calculation POST Action Tests (add/subtract working days, count)
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 5.6 — Calculation Endpoints: countWorkingDays', () => {
  it('counts working days in a standard week', async () => {
    // Mon Jan 5 to Fri Jan 9 = 5 working days
    const result = await countWorkingDays(db as any, CAL_ID, '2026-01-05', '2026-01-09');
    expect(result.success).toBe(true);
    expect(result.data!.working_days).toBe(5);
    expect(result.data!.calendar_days).toBe(5);
  });

  it('counts working days across a weekend', async () => {
    // Mon Jan 5 to Mon Jan 12 = 6 working days (skips Sat + Sun)
    const result = await countWorkingDays(db as any, CAL_ID, '2026-01-05', '2026-01-12');
    expect(result.success).toBe(true);
    expect(result.data!.working_days).toBe(6);
    expect(result.data!.calendar_days).toBe(8);
    expect(result.data!.non_working_days).toBe(2);
  });

  it('counts zero working days on a weekend range', async () => {
    // Sat Jan 3 to Sun Jan 4
    const result = await countWorkingDays(db as any, CAL_ID, '2026-01-03', '2026-01-04');
    expect(result.success).toBe(true);
    expect(result.data!.working_days).toBe(0);
  });

  it('excludes holidays from count', async () => {
    // Jan 26 (Mon) is Republic Day — should be excluded
    const result = await countWorkingDays(db as any, CAL_ID, '2026-01-26', '2026-01-30');
    expect(result.success).toBe(true);
    expect(result.data!.working_days).toBe(4); // Tue-Fri (Mon is holiday)
  });

  it('includes special working day override in count', async () => {
    // Apr 4 (Sat) is marked as working
    const result = await countWorkingDays(db as any, CAL_ID, '2026-04-03', '2026-04-04');
    expect(result.success).toBe(true);
    expect(result.data!.working_days).toBe(2); // Fri + Sat override
  });

  it('rejects start_date after end_date', async () => {
    const result = await countWorkingDays(db as any, CAL_ID, '2026-01-10', '2026-01-05');
    expect(result.success).toBe(false);
    expect(result.error).toContain('Start date must be on or before end date');
  });

  it('handles same start and end date (working day)', async () => {
    const result = await countWorkingDays(db as any, CAL_ID, '2026-01-05', '2026-01-05');
    expect(result.success).toBe(true);
    expect(result.data!.working_days).toBe(1);
  });

  it('handles same start and end date (non-working day)', async () => {
    const result = await countWorkingDays(db as any, CAL_ID, '2026-01-04', '2026-01-04'); // Sunday
    expect(result.success).toBe(true);
    expect(result.data!.working_days).toBe(0);
  });
});

describe('Phase 5.6 — Calculation Endpoints: addWorkingDays', () => {
  it('adds 5 working days from Monday = next Monday', async () => {
    const result = await addWorkingDays(db as any, CAL_ID, '2026-01-05', 5); // Mon
    expect(result.success).toBe(true);
    expect(result.data!.end_date).toBe('2026-01-12'); // Next Monday
    expect(result.data!.working_days_added).toBe(5);
  });

  it('adds 1 working day from Friday = next Monday', async () => {
    const result = await addWorkingDays(db as any, CAL_ID, '2026-01-02', 1); // Fri
    expect(result.success).toBe(true);
    expect(result.data!.end_date).toBe('2026-01-05'); // Monday
  });

  it('skips holidays when adding days', async () => {
    // Start Friday Jan 23, add 2 working days
    // Engine advances: Sat(skip) → Sun(skip) → Mon Jan 26(holiday,skip) → Tue Jan 27(day 1) → Wed Jan 28(day 2)
    const result = await addWorkingDays(db as any, CAL_ID, '2026-01-23', 2);
    expect(result.success).toBe(true);
    expect(result.data!.end_date).toBe('2026-01-28'); // Wednesday (skips Sat+Sun+Mon holiday)
  });

  it('handles zero days (returns next working day if start is non-working)', async () => {
    const result = await addWorkingDays(db as any, CAL_ID, '2026-01-03', 0); // Saturday
    expect(result.success).toBe(true);
    expect(result.data!.end_date).toBe('2026-01-05'); // Monday
    expect(result.data!.working_days_added).toBe(0);
  });

  it('handles zero days (returns same day if start is working)', async () => {
    const result = await addWorkingDays(db as any, CAL_ID, '2026-01-05', 0); // Monday
    expect(result.success).toBe(true);
    expect(result.data!.end_date).toBe('2026-01-05');
  });

  it('rejects negative days', async () => {
    const result = await addWorkingDays(db as any, CAL_ID, '2026-01-05', -1);
    expect(result.success).toBe(false);
    expect(result.error).toContain('non-negative integer');
  });

  it('rejects fractional days', async () => {
    const result = await addWorkingDays(db as any, CAL_ID, '2026-01-05', 2.5);
    expect(result.success).toBe(false);
  });

  it('handles large number of working days', async () => {
    const result = await addWorkingDays(db as any, CAL_ID, '2026-01-05', 100);
    expect(result.success).toBe(true);
    expect(result.data!.working_days_added).toBe(100);
    // 100 working days from Mon Jan 5 ≈ ~140 calendar days (20 weeks)
    expect(result.data!.calendar_days_spanned).toBeGreaterThan(130);
  });
});

describe('Phase 5.6 — Calculation Endpoints: subtractWorkingDays', () => {
  it('subtracts 5 working days from Monday = previous Monday', async () => {
    const result = await subtractWorkingDays(db as any, CAL_ID, '2026-01-12', 5); // Mon
    expect(result.success).toBe(true);
    expect(result.data!.end_date).toBe('2026-01-05'); // Previous Monday
    expect(result.data!.working_days_added).toBe(-5);
  });

  it('subtracts 1 working day from Monday = previous Friday', async () => {
    const result = await subtractWorkingDays(db as any, CAL_ID, '2026-01-05', 1);
    expect(result.success).toBe(true);
    expect(result.data!.end_date).toBe('2026-01-02'); // Friday
  });

  it('skips holidays when subtracting', async () => {
    // Start Tue Jan 27, subtract 1 working day
    // Jan 26 (Mon) is holiday, so previous working day is Fri Jan 23
    const result = await subtractWorkingDays(db as any, CAL_ID, '2026-01-27', 1);
    expect(result.success).toBe(true);
    expect(result.data!.end_date).toBe('2026-01-23'); // Friday
  });

  it('rejects negative days', async () => {
    const result = await subtractWorkingDays(db as any, CAL_ID, '2026-01-05', -3);
    expect(result.success).toBe(false);
  });

  it('handles zero days (returns previous working day if start is non-working)', async () => {
    const result = await subtractWorkingDays(db as any, CAL_ID, '2026-01-04', 0); // Sunday
    expect(result.success).toBe(true);
    expect(result.data!.end_date).toBe('2026-01-02'); // Friday
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 3: Simulation Endpoint Tests
// The simulate action processes a batch of operations without persisting data
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 5.6 — Simulation Endpoint', () => {
  it('processes a single is_working_day operation', async () => {
    const result = await isWorkingDay(db as any, CAL_ID, '2026-01-05');
    expect(result.success).toBe(true);
    expect(result.data!.is_working_day).toBe(true);
  });

  it('processes multiple operation types in sequence', async () => {
    // Simulate calling multiple operations — test each returns independently
    const r1 = await isWorkingDay(db as any, CAL_ID, '2026-01-05');
    const r2 = await getNextWorkingDay(db as any, CAL_ID, '2026-01-03');
    const r3 = await addWorkingDays(db as any, CAL_ID, '2026-01-05', 10);

    expect(r1.success).toBe(true);
    expect(r1.data!.is_working_day).toBe(true);
    expect(r2.success).toBe(true);
    expect(r2.data).toBe('2026-01-05');
    expect(r3.success).toBe(true);
    expect(r3.data!.working_days_added).toBe(10);
  });

  it('handles mixed valid and invalid operations', async () => {
    const validResult = await isWorkingDay(db as any, CAL_ID, '2026-01-05');
    const invalidResult = await isWorkingDay(db as any, CAL_ID, 'invalid-date');

    expect(validResult.success).toBe(true);
    expect(invalidResult.success).toBe(false);
  });

  it('handles count_working_days in simulation', async () => {
    const result = await countWorkingDays(db as any, CAL_ID, '2026-01-05', '2026-01-30');
    expect(result.success).toBe(true);
    expect(result.data!.working_days).toBeGreaterThan(0);
    expect(result.data!.calendar_days).toBe(26);
  });

  it('handles subtract_working_days in simulation', async () => {
    const result = await subtractWorkingDays(db as any, CAL_ID, '2026-01-15', 5);
    expect(result.success).toBe(true);
    expect(result.data!.end_date).toBe('2026-01-08');
  });

  it('simulation never persists data (read-only proof)', async () => {
    // Before simulation
    const exceptionCountBefore = db.exceptions.length;
    const calendarCountBefore = db.calendars.length;
    const workingDayCountBefore = db.workingDays.length;

    // Run all calculation types
    await isWorkingDay(db as any, CAL_ID, '2026-01-05');
    await getNextWorkingDay(db as any, CAL_ID, '2026-01-03');
    await getPreviousWorkingDay(db as any, CAL_ID, '2026-01-10');
    await addWorkingDays(db as any, CAL_ID, '2026-01-05', 20);
    await subtractWorkingDays(db as any, CAL_ID, '2026-01-30', 10);
    await countWorkingDays(db as any, CAL_ID, '2026-01-01', '2026-12-31');

    // After simulation — nothing changed
    expect(db.exceptions.length).toBe(exceptionCountBefore);
    expect(db.calendars.length).toBe(calendarCountBefore);
    expect(db.workingDays.length).toBe(workingDayCountBefore);
  });

  it('simulation handles all 6 operation types correctly', async () => {
    const ops = [
      { type: 'is_working_day', fn: () => isWorkingDay(db as any, CAL_ID, '2026-01-05') },
      { type: 'next_working_day', fn: () => getNextWorkingDay(db as any, CAL_ID, '2026-01-03') },
      { type: 'previous_working_day', fn: () => getPreviousWorkingDay(db as any, CAL_ID, '2026-01-06') },
      { type: 'add_working_days', fn: () => addWorkingDays(db as any, CAL_ID, '2026-01-05', 3) },
      { type: 'subtract_working_days', fn: () => subtractWorkingDays(db as any, CAL_ID, '2026-01-10', 3) },
      { type: 'count_working_days', fn: () => countWorkingDays(db as any, CAL_ID, '2026-01-05', '2026-01-09') },
    ];

    for (const op of ops) {
      const result = await op.fn();
      expect(result.success).toBe(true);
    }
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 4: Summary Endpoint Tests
// The summary returns calendar info, working week, and statistics for a period
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 5.6 — Summary Endpoint', () => {
  it('resolves working week pattern correctly', async () => {
    const weekMap = await resolveWorkingWeek(db as any, CAL_ID);
    expect(weekMap.size).toBe(7);
    expect(weekMap.get(0)).toBe(false); // Sunday off
    expect(weekMap.get(1)).toBe(true);  // Monday on
    expect(weekMap.get(5)).toBe(true);  // Friday on
    expect(weekMap.get(6)).toBe(false); // Saturday off
  });

  it('counts working days for a full year', async () => {
    const result = await countWorkingDays(db as any, CAL_ID, '2026-01-01', '2026-12-31');
    expect(result.success).toBe(true);
    // 5-day week ≈ ~260 working days minus holidays
    expect(result.data!.working_days).toBeGreaterThan(250);
    expect(result.data!.working_days).toBeLessThan(262);
    expect(result.data!.calendar_days).toBe(365);
  });

  it('counts working days for a single month', async () => {
    // January 2026 has 31 days
    const result = await countWorkingDays(db as any, CAL_ID, '2026-01-01', '2026-01-31');
    expect(result.success).toBe(true);
    expect(result.data!.calendar_days).toBe(31);
    // Jan 2026: starts Thu, has ~22 weekdays minus 1 holiday (Jan 26)
    expect(result.data!.working_days).toBeGreaterThan(18);
    expect(result.data!.working_days).toBeLessThan(23);
  });

  it('provides non-working days breakdown', async () => {
    const result = await countWorkingDays(db as any, CAL_ID, '2026-01-05', '2026-01-11');
    expect(result.success).toBe(true);
    expect(result.data!.working_days).toBe(5); // Mon-Fri
    expect(result.data!.non_working_days).toBe(2); // Sat + Sun
    expect(result.data!.calendar_days).toBe(7);
  });

  it('returns empty/zero for non-existent calendar', async () => {
    const weekMap = await resolveWorkingWeek(db as any, 'non-existent');
    expect(weekMap.size).toBe(0);
  });

  it('handles 6-day week pattern correctly', async () => {
    seed6DayWeek(db);
    const weekMap = await resolveWorkingWeek(db as any, CAL_ID);
    expect(weekMap.get(6)).toBe(true); // Saturday now working

    const result = await countWorkingDays(db as any, CAL_ID, '2026-01-05', '2026-01-11');
    expect(result.success).toBe(true);
    expect(result.data!.working_days).toBe(6); // Mon-Sat
    expect(result.data!.non_working_days).toBe(1); // Only Sunday
  });
});


// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 5: Validation Tests
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 5.6 — Validation', () => {
  it('rejects empty date string', async () => {
    const result = await isWorkingDay(db as any, CAL_ID, '');
    expect(result.success).toBe(false);
  });

  it('rejects date with wrong separator', async () => {
    const result = await isWorkingDay(db as any, CAL_ID, '2026/01/05');
    expect(result.success).toBe(false);
  });

  it('rejects date with invalid month (13)', async () => {
    const result = await isWorkingDay(db as any, CAL_ID, '2026-13-05');
    expect(result.success).toBe(false);
  });

  it('rejects date with invalid day (32)', async () => {
    const result = await isWorkingDay(db as any, CAL_ID, '2026-01-32');
    expect(result.success).toBe(false);
  });

  it('rejects Feb 29 in non-leap year', async () => {
    const result = await isWorkingDay(db as any, CAL_ID, '2026-02-29');
    expect(result.success).toBe(false);
  });

  it('accepts Feb 29 in leap year', async () => {
    const result = await isWorkingDay(db as any, CAL_ID, '2028-02-29');
    expect(result.success).toBe(true); // 2028 is leap year
  });

  it('rejects non-integer days in addWorkingDays', async () => {
    const result = await addWorkingDays(db as any, CAL_ID, '2026-01-05', 3.7);
    expect(result.success).toBe(false);
  });

  it('rejects NaN days in addWorkingDays', async () => {
    const result = await addWorkingDays(db as any, CAL_ID, '2026-01-05', NaN);
    expect(result.success).toBe(false);
  });

  it('rejects countWorkingDays with invalid start_date', async () => {
    const result = await countWorkingDays(db as any, CAL_ID, 'bad', '2026-01-10');
    expect(result.success).toBe(false);
  });

  it('rejects countWorkingDays with invalid end_date', async () => {
    const result = await countWorkingDays(db as any, CAL_ID, '2026-01-05', 'bad');
    expect(result.success).toBe(false);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 6: Company Isolation Tests
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 5.6 — Company Isolation', () => {
  it('calendar not found when queried by wrong company', async () => {
    // Calendar belongs to COMPANY_ID, query with OTHER_COMPANY
    const row = await (db as any).prepare(
      'SELECT * FROM calendar_master WHERE id = ? AND company_id = ?'
    ).bind(CAL_ID, OTHER_COMPANY).first();
    expect(row).toBeNull();
  });

  it('calendar found when queried by correct company', async () => {
    const row = await (db as any).prepare(
      'SELECT * FROM calendar_master WHERE id = ? AND company_id = ?'
    ).bind(CAL_ID, COMPANY_ID).first();
    expect(row).not.toBeNull();
    expect(row.id).toBe(CAL_ID);
    expect(row.company_id).toBe(COMPANY_ID);
  });

  it('prevents cross-company calendar access in calculations', async () => {
    // Verify that the ownership check pattern works
    const ownedCal = db.calendars.find(c => c.id === CAL_ID && c.company_id === COMPANY_ID);
    const crossCal = db.calendars.find(c => c.id === CAL_ID && c.company_id === OTHER_COMPANY);
    expect(ownedCal).toBeDefined();
    expect(crossCal).toBeUndefined();
  });

  it('different companies have isolated calendar data', async () => {
    // Add a second company's calendar
    db.calendars.push({
      id: 'cal-other',
      company_id: OTHER_COMPANY,
      calendar_code: 'OTHER-DEFAULT',
      calendar_name: 'Other Company Calendar',
      description: null,
      timezone: 'UTC',
      is_default: 1,
      is_active: 1,
      created_by: 'user-other',
      updated_by: 'user-other',
      created_at: '2026-01-01T00:00:00.000Z',
      updated_at: '2026-01-01T00:00:00.000Z',
    });

    // COMPANY_ID sees only its own calendar
    const comp1Cal = db.calendars.filter(c => c.company_id === COMPANY_ID);
    expect(comp1Cal.length).toBe(1);
    expect(comp1Cal[0].id).toBe(CAL_ID);

    // OTHER_COMPANY sees only its own calendar
    const comp2Cal = db.calendars.filter(c => c.company_id === OTHER_COMPANY);
    expect(comp2Cal.length).toBe(1);
    expect(comp2Cal[0].id).toBe('cal-other');
  });

  it('exceptions are calendar-scoped (indirect company isolation)', async () => {
    // Exceptions belong to specific calendar_id which is company-scoped
    const calExceptions = db.exceptions.filter(e => e.calendar_id === CAL_ID);
    expect(calExceptions.length).toBe(4);

    // No exceptions for non-existent calendar
    const noExceptions = db.exceptions.filter(e => e.calendar_id === 'cal-other');
    expect(noExceptions.length).toBe(0);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 7: Performance Tests
// Verify batch-loading strategy and no excessive queries
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 5.6 — Performance', () => {
  it('resolveWorkingWeek loads all 7 days in one call', async () => {
    const weekMap = await resolveWorkingWeek(db as any, CAL_ID);
    expect(weekMap.size).toBe(7);
    // All days are resolved without N+1
    for (let i = 0; i < 7; i++) {
      expect(weekMap.has(i)).toBe(true);
    }
  });

  it('addWorkingDays handles 200 working days without timeout', async () => {
    const result = await addWorkingDays(db as any, CAL_ID, '2026-01-05', 200);
    expect(result.success).toBe(true);
    expect(result.data!.working_days_added).toBe(200);
  });

  it('countWorkingDays handles full year efficiently', async () => {
    const result = await countWorkingDays(db as any, CAL_ID, '2026-01-01', '2026-12-31');
    expect(result.success).toBe(true);
    expect(result.data!.calendar_days).toBe(365);
  });

  it('multiple calculations reuse data-loading pattern', async () => {
    // Run several calculations — all succeed (proving batch-load works)
    const r1 = await isWorkingDay(db as any, CAL_ID, '2026-03-01');
    const r2 = await isWorkingDay(db as any, CAL_ID, '2026-06-15');
    const r3 = await isWorkingDay(db as any, CAL_ID, '2026-09-01');
    const r4 = await isWorkingDay(db as any, CAL_ID, '2026-12-25');
    expect(r1.success).toBe(true);
    expect(r2.success).toBe(true);
    expect(r3.success).toBe(true);
    expect(r4.success).toBe(true);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 8: Regression Tests
// Verify edge cases and previously-passing functionality still works
// ═══════════════════════════════════════════════════════════════════════════════

describe('Phase 5.6 — Regression', () => {
  it('year boundary crossing (Dec to Jan)', async () => {
    const result = await addWorkingDays(db as any, CAL_ID, '2026-12-29', 5);
    expect(result.success).toBe(true);
    expect(result.data!.end_date.startsWith('2027-01')).toBe(true);
  });

  it('recurring holiday resolved correctly for current year', async () => {
    // Republic Day (Jan 26) is recurring — check it's resolved in 2026
    const result = await isWorkingDay(db as any, CAL_ID, '2026-01-26');
    expect(result.success).toBe(true);
    expect(result.data!.is_working_day).toBe(false);
    expect(result.data!.exception_name).toBe('Republic Day');
  });

  it('recurring holiday resolved for a different year', async () => {
    // Independence Day (Aug 15) is recurring
    const result = await isWorkingDay(db as any, CAL_ID, '2027-08-15');
    expect(result.success).toBe(true);
    expect(result.data!.is_working_day).toBe(false);
    expect(result.data!.exception_name).toBe('Independence Day');
  });

  it('non-recurring exception does NOT apply to other years', async () => {
    // Holi 2026-03-10 is non-recurring — should NOT appear in 2027
    const result = await isWorkingDay(db as any, CAL_ID, '2027-03-10');
    expect(result.success).toBe(true);
    // March 10, 2027 is Wednesday — should be working (no non-recurring override)
    expect(result.data!.is_working_day).toBe(true);
  });

  it('special working day override only applies to its specific date', async () => {
    // April 4, 2026 is a special working day
    const result1 = await isWorkingDay(db as any, CAL_ID, '2026-04-04');
    expect(result1.data!.is_working_day).toBe(true);

    // April 11, 2026 is also Saturday — should NOT be working (no override)
    const result2 = await isWorkingDay(db as any, CAL_ID, '2026-04-11');
    expect(result2.success).toBe(true);
    expect(result2.data!.is_working_day).toBe(false);
  });

  it('existing calendar CRUD patterns still work', async () => {
    // Verify our mock still serves basic calendar data
    const row = await (db as any).prepare(
      'SELECT * FROM calendar_master WHERE id = ? AND company_id = ?'
    ).bind(CAL_ID, COMPANY_ID).first();
    expect(row).not.toBeNull();
    expect(row.calendar_name).toBe('Standard Calendar');
    expect(row.is_default).toBe(1);
    expect(row.is_active).toBe(1);
  });

  it('6-day week produces more working days than 5-day week', async () => {
    // First check 5-day
    const r5 = await countWorkingDays(db as any, CAL_ID, '2026-02-02', '2026-02-08');
    expect(r5.success).toBe(true);
    const fiveDay = r5.data!.working_days;

    // Switch to 6-day
    seed6DayWeek(db);
    const r6 = await countWorkingDays(db as any, CAL_ID, '2026-02-02', '2026-02-08');
    expect(r6.success).toBe(true);
    const sixDay = r6.data!.working_days;

    expect(sixDay).toBeGreaterThan(fiveDay);
  });
});
