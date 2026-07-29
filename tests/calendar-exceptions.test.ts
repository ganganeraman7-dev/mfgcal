/**
 * Test: Working Calendar Engine — Calendar Exception Management
 *
 * Phase 5.3 — Unit tests for exception CRUD, validation, bulk operations,
 * filtering, search, company isolation, duplicate prevention, and audit.
 *
 * Uses a D1 mock that handles the SQL patterns issued by the calendar service.
 */
import { describe, it, expect, beforeEach } from 'vitest';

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

  prepare(sql: string) { return new Stmt(this, sql); }

  _query(sql: string, params: any[], mode: string): any {
    const s = sql.toLowerCase().replace(/\s+/g, ' ').trim();

    // ── INSERT into audit_logs
    if (s.includes('insert into audit_logs')) {
      this.auditLogs.push({
        id: params[0], user_id: params[1], user_email: params[2],
        action: params[3], entity_type: params[4], entity_id: params[5],
      });
      return null;
    }

    // ── INSERT into calendar_master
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

    // ── INSERT into calendar_working_days
    if (s.includes('insert into calendar_working_days')) {
      this.workingDays.push({
        id: params[0], calendar_id: params[1], weekday: params[2],
        is_working_day: params[3],
        created_at: '2026-07-29T00:00:00', updated_at: '2026-07-29T00:00:00',
      });
      return null;
    }

    // ── INSERT into calendar_exceptions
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

    // ── DELETE from calendar_exceptions
    if (s.includes('delete from calendar_exceptions') && s.includes('id = ?')) {
      const id = params[0];
      const companyId = params[1];
      this.exceptions = this.exceptions.filter(e => !(e.id === id && e.company_id === companyId));
      return null;
    }

    // ── DELETE from calendar_working_days
    if (s.includes('delete from calendar_working_days')) {
      const calendarId = params[0];
      this.workingDays = this.workingDays.filter(d => d.calendar_id !== calendarId);
      return null;
    }

    // ── UPDATE calendar_exceptions
    if (s.includes('update calendar_exceptions set')) {
      const excId = params[params.length - 2];
      const companyId = params[params.length - 1];
      const exc = this.exceptions.find(e => e.id === excId && e.company_id === companyId);
      if (exc) {
        exc.updated_at = '2026-07-29T00:00:01';
        // Parse SET clauses
        const setSection = sql.toLowerCase().split('set ')[1]?.split(' where ')[0] || '';
        const setClauses = setSection.split(',').map((c: string) => c.trim());
        let paramIdx = 0;
        for (const clause of setClauses) {
          if (clause.includes("datetime('now')")) continue;
          if (clause.includes('= ?')) {
            const field = clause.split('=')[0].trim();
            if (field === 'updated_by') { exc.updated_by = params[paramIdx]; }
            else if (field === 'exception_date') { exc.exception_date = params[paramIdx]; }
            else if (field === 'exception_type') { exc.exception_type = params[paramIdx]; }
            else if (field === 'exception_category') { exc.exception_category = params[paramIdx]; }
            else if (field === 'name') { exc.name = params[paramIdx]; }
            else if (field === 'description') { exc.description = params[paramIdx]; }
            else if (field === 'is_recurring') { exc.is_recurring = params[paramIdx]; }
            else if (field === 'recurrence_type') { exc.recurrence_type = params[paramIdx]; }
            paramIdx++;
          }
        }
      }
      return null;
    }

    // ── SELECT from calendar_exceptions: duplicate check
    if (s.includes('from calendar_exceptions') && s.includes('calendar_id = ?') && s.includes('exception_date = ?') && s.includes('exception_type = ?')) {
      const calId = params[0];
      const date = params[1];
      const type = params[2];
      const excludeId = s.includes('id != ?') ? params[3] : null;
      const found = this.exceptions.find(e =>
        e.calendar_id === calId && e.exception_date === date && e.exception_type === type &&
        (excludeId ? e.id !== excludeId : true)
      );
      if (mode === 'first') return found ? { id: found.id } : null;
      return found ? [found] : [];
    }

    // ── SELECT from calendar_exceptions: single by id + company_id
    if (s.includes('from calendar_exceptions') && s.match(/where id = \?/) && s.includes('company_id = ?') && !s.includes('calendar_id = ?') && !s.includes('count')) {
      const id = params[0];
      const companyId = params[1];
      const exc = this.exceptions.find(e => e.id === id && e.company_id === companyId);
      if (mode === 'first') return exc || null;
      return exc ? [exc] : [];
    }

    // ── SELECT from calendar_exceptions: COUNT
    if (s.includes('count(*)') && s.includes('calendar_exceptions')) {
      let filtered = this._filterExceptions(sql, params);
      if (mode === 'first') return { cnt: filtered.length };
      return filtered.length;
    }

    // ── SELECT from calendar_exceptions: list with pagination (MUST be before export handler)
    if (s.includes('from calendar_exceptions') && s.includes('limit') && s.includes('offset')) {
      let filtered = this._filterExceptions(sql, params);
      // Sort
      const orderMatch = sql.match(/ORDER BY (\w+) (ASC|DESC)/i);
      if (orderMatch) {
        const field = orderMatch[1];
        const dir = orderMatch[2].toUpperCase();
        filtered.sort((a: any, b: any) => {
          const va = a[field] || '';
          const vb = b[field] || '';
          return dir === 'ASC' ? va.localeCompare(vb) : vb.localeCompare(va);
        });
      }
      const limit = params[params.length - 2];
      const offset = params[params.length - 1];
      const paged = filtered.slice(offset, offset + limit);
      if (mode === 'all') return paged;
      return paged[0] || null;
    }

    // ── SELECT from calendar_exceptions: export (no limit/offset, specific pattern)
    if (s.includes('from calendar_exceptions') && s.includes('order by exception_date') && !s.includes('limit')) {
      // Export query: SELECT ... WHERE calendar_id = ? AND company_id = ? [AND date filters] ORDER BY exception_date ASC
      let filtered = this.exceptions.filter(e => e.calendar_id === params[0] && e.company_id === params[1]);
      let pIdx = 2;
      if (s.includes('exception_date >= ?')) {
        filtered = filtered.filter(e => e.exception_date >= params[pIdx]);
        pIdx++;
      }
      if (s.includes('exception_date <= ?')) {
        filtered = filtered.filter(e => e.exception_date <= params[pIdx]);
        pIdx++;
      }
      filtered.sort((a: any, b: any) => a.exception_date.localeCompare(b.exception_date));
      if (mode === 'all') return filtered;
      return filtered[0] || null;
    }

    // ── SELECT from calendar_master: by id + company_id (for ownership check)
    if (s.includes('from calendar_master') && s.includes('id = ?') && s.includes('company_id = ?')) {
      const id = params[0];
      const companyId = params[1];
      const cal = this.calendars.find(c => c.id === id && c.company_id === companyId);
      if (mode === 'first') return cal || null;
      return cal ? [cal] : [];
    }

    // ── SELECT from calendar_working_days
    if (s.includes('from calendar_working_days') && s.includes('select')) {
      const calendarId = params[0];
      const results = this.workingDays.filter(d => d.calendar_id === calendarId).sort((a: any, b: any) => a.weekday - b.weekday);
      if (mode === 'all') return results;
      return results[0] || null;
    }

    // ── SELECT: COUNT calendar_master
    if (s.includes('count(*)') && s.includes('calendar_master')) {
      const companyId = params[0];
      const filtered = this.calendars.filter(c => c.company_id === companyId);
      if (mode === 'first') return { cnt: filtered.length };
      return filtered.length;
    }

    // ── UPDATE calendar_master (generic)
    if (s.includes('update calendar_master')) {
      return null;
    }

    // Default fallback
    if (mode === 'first') return null;
    if (mode === 'all') return [];
    return null;
  }

  _filterExceptions(sql: string, params: any[]): any[] {
    const s = sql.toLowerCase().replace(/\s+/g, ' ').trim();
    let filtered = [...this.exceptions];
    let paramIdx = 0;

    // company_id = ?
    if (s.includes('company_id = ?')) {
      filtered = filtered.filter(e => e.company_id === params[paramIdx]);
      paramIdx++;
    }

    // calendar_id = ? (only if it's a WHERE condition, not in LIMIT clause)
    if (s.includes('calendar_id = ?') && !s.includes('select id from calendar_exceptions')) {
      filtered = filtered.filter(e => e.calendar_id === params[paramIdx]);
      paramIdx++;
    }

    // exception_date >= ?
    if (s.includes('exception_date >= ?')) {
      filtered = filtered.filter(e => e.exception_date >= params[paramIdx]);
      paramIdx++;
    }

    // exception_date <= ?
    if (s.includes('exception_date <= ?')) {
      filtered = filtered.filter(e => e.exception_date <= params[paramIdx]);
      paramIdx++;
    }

    // exception_type = ?
    if (s.includes('exception_type = ?') && !s.includes('calendar_id = ? and exception_date = ? and exception_type = ?')) {
      filtered = filtered.filter(e => e.exception_type === params[paramIdx]);
      paramIdx++;
    }

    // exception_category = ?
    if (s.includes('exception_category = ?')) {
      filtered = filtered.filter(e => e.exception_category === params[paramIdx]);
      paramIdx++;
    }

    // is_recurring = ?
    if (s.includes('is_recurring = ?')) {
      filtered = filtered.filter(e => e.is_recurring === params[paramIdx]);
      paramIdx++;
    }

    // LIKE search (name LIKE ? OR description LIKE ?)
    if (s.includes('like ?')) {
      const term = params[paramIdx]?.replace(/%/g, '').toLowerCase();
      filtered = filtered.filter(e =>
        e.name.toLowerCase().includes(term) ||
        (e.description || '').toLowerCase().includes(term)
      );
    }

    return filtered;
  }
}

// ─── Mock crypto.randomUUID ───────────────────────────────────────────────────

let uuidCounter = 0;
const originalCrypto = globalThis.crypto;
Object.defineProperty(globalThis, 'crypto', {
  value: {
    ...originalCrypto,
    randomUUID: () => `exc-uuid-${++uuidCounter}`,
    getRandomValues: (arr: Uint8Array) => { arr.fill(1); return arr; },
  },
  writable: true,
});

// ─── Import Service Functions ─────────────────────────────────────────────────

import {
  createException,
  getException,
  updateException,
  deleteException,
  listExceptions,
  bulkCreateExceptions,
  exportExceptions,
  importExceptions,
} from '../src/lib/calendar/calendar-exception-service';

// ─── Test Constants ───────────────────────────────────────────────────────────

const COMPANY_A = 'company-a';
const COMPANY_B = 'company-b';
const USER_ID = 'user-1';
const USER_EMAIL = 'admin@example.com';
const CAL_ID = 'cal-1';
const CAL_ID_B = 'cal-b1';

function seedCalendar(db: D1Mock, id: string, companyId: string) {
  db.calendars.push({
    id, company_id: companyId, calendar_code: `CAL-${id}`,
    calendar_name: `Calendar ${id}`, description: null,
    timezone: 'Asia/Kolkata', is_default: 1, is_active: 1,
    created_by: USER_ID, updated_by: USER_ID,
    created_at: '2026-07-29T00:00:00', updated_at: '2026-07-29T00:00:00',
  });
}

function seedException(db: D1Mock, overrides: Partial<any> = {}) {
  const exc = {
    id: `exc-seed-${++uuidCounter}`,
    company_id: COMPANY_A,
    calendar_id: CAL_ID,
    exception_date: '2026-01-26',
    exception_type: 'holiday',
    exception_category: 'national_holiday',
    name: 'Republic Day',
    description: null,
    is_recurring: 1,
    recurrence_type: 'yearly',
    created_by: USER_ID,
    updated_by: USER_ID,
    created_at: '2026-07-29T00:00:00',
    updated_at: '2026-07-29T00:00:00',
    ...overrides,
  };
  db.exceptions.push(exc);
  return exc;
}



// ═══════════════════════════════════════════════════════════════════════════════
// TEST SUITES
// ═══════════════════════════════════════════════════════════════════════════════

describe('Calendar Exceptions — Phase 5.3', () => {
  let db: D1Mock;

  beforeEach(() => {
    db = new D1Mock();
    uuidCounter = 0;
    seedCalendar(db, CAL_ID, COMPANY_A);
    seedCalendar(db, CAL_ID_B, COMPANY_B);
  });

  // ─── CREATE EXCEPTION ─────────────────────────────────────────────────────

  describe('createException', () => {
    it('creates a holiday exception successfully', async () => {
      const result = await createException(db as any, COMPANY_A, {
        calendar_id: CAL_ID,
        exception_date: '2026-01-26',
        exception_type: 'holiday',
        exception_category: 'national_holiday',
        name: 'Republic Day',
        is_recurring: true,
      }, USER_ID, USER_EMAIL);

      expect(result.success).toBe(true);
      expect(result.data).toBeDefined();
      expect(result.data!.exception_date).toBe('2026-01-26');
      expect(result.data!.exception_type).toBe('holiday');
      expect(result.data!.exception_category).toBe('national_holiday');
      expect(result.data!.name).toBe('Republic Day');
      expect(result.data!.is_recurring).toBe(1);
      expect(result.data!.recurrence_type).toBe('yearly');
    });

    it('creates a special working day exception', async () => {
      const result = await createException(db as any, COMPANY_A, {
        calendar_id: CAL_ID,
        exception_date: '2026-12-28',
        exception_type: 'working_day',
        exception_category: 'special_working_day',
        name: 'Makeup Saturday',
        is_recurring: false,
      }, USER_ID, USER_EMAIL);

      expect(result.success).toBe(true);
      expect(result.data!.exception_type).toBe('working_day');
      expect(result.data!.is_recurring).toBe(0);
      expect(result.data!.recurrence_type).toBe('none');
    });

    it('creates a half-day exception', async () => {
      const result = await createException(db as any, COMPANY_A, {
        calendar_id: CAL_ID,
        exception_date: '2026-12-31',
        exception_type: 'half_day',
        exception_category: 'half_day',
        name: 'New Year Eve',
      }, USER_ID, USER_EMAIL);

      expect(result.success).toBe(true);
      expect(result.data!.exception_type).toBe('half_day');
    });

    it('rejects missing calendar_id', async () => {
      const result = await createException(db as any, COMPANY_A, {
        calendar_id: '',
        exception_date: '2026-01-26',
        exception_type: 'holiday',
        exception_category: 'national_holiday',
        name: 'Test',
      }, USER_ID, USER_EMAIL);

      expect(result.success).toBe(false);
      expect(result.errors).toBeDefined();
      expect(result.errors!.some(e => e.field === 'calendar_id')).toBe(true);
    });

    it('rejects missing exception_date', async () => {
      const result = await createException(db as any, COMPANY_A, {
        calendar_id: CAL_ID,
        exception_date: '',
        exception_type: 'holiday',
        exception_category: 'national_holiday',
        name: 'Test',
      }, USER_ID, USER_EMAIL);

      expect(result.success).toBe(false);
      expect(result.errors!.some(e => e.field === 'exception_date')).toBe(true);
    });

    it('rejects invalid date format', async () => {
      const result = await createException(db as any, COMPANY_A, {
        calendar_id: CAL_ID,
        exception_date: '26-01-2026',
        exception_type: 'holiday',
        exception_category: 'national_holiday',
        name: 'Test',
      }, USER_ID, USER_EMAIL);

      expect(result.success).toBe(false);
      expect(result.errors!.some(e => e.code === 'format')).toBe(true);
    });

    it('rejects invalid date values (Feb 30)', async () => {
      const result = await createException(db as any, COMPANY_A, {
        calendar_id: CAL_ID,
        exception_date: '2026-02-30',
        exception_type: 'holiday',
        exception_category: 'national_holiday',
        name: 'Test',
      }, USER_ID, USER_EMAIL);

      expect(result.success).toBe(false);
      expect(result.errors!.some(e => e.code === 'format')).toBe(true);
    });

    it('rejects invalid exception_type', async () => {
      const result = await createException(db as any, COMPANY_A, {
        calendar_id: CAL_ID,
        exception_date: '2026-01-26',
        exception_type: 'invalid_type' as any,
        exception_category: 'national_holiday',
        name: 'Test',
      }, USER_ID, USER_EMAIL);

      expect(result.success).toBe(false);
      expect(result.errors!.some(e => e.field === 'exception_type')).toBe(true);
    });

    it('rejects invalid exception_category', async () => {
      const result = await createException(db as any, COMPANY_A, {
        calendar_id: CAL_ID,
        exception_date: '2026-01-26',
        exception_type: 'holiday',
        exception_category: 'bad_category' as any,
        name: 'Test',
      }, USER_ID, USER_EMAIL);

      expect(result.success).toBe(false);
      expect(result.errors!.some(e => e.field === 'exception_category')).toBe(true);
    });

    it('rejects missing name', async () => {
      const result = await createException(db as any, COMPANY_A, {
        calendar_id: CAL_ID,
        exception_date: '2026-01-26',
        exception_type: 'holiday',
        exception_category: 'national_holiday',
        name: '',
      }, USER_ID, USER_EMAIL);

      expect(result.success).toBe(false);
      expect(result.errors!.some(e => e.field === 'name')).toBe(true);
    });

    it('rejects name exceeding max length', async () => {
      const result = await createException(db as any, COMPANY_A, {
        calendar_id: CAL_ID,
        exception_date: '2026-01-26',
        exception_type: 'holiday',
        exception_category: 'national_holiday',
        name: 'A'.repeat(201),
      }, USER_ID, USER_EMAIL);

      expect(result.success).toBe(false);
      expect(result.errors!.some(e => e.code === 'max_length')).toBe(true);
    });

    it('rejects calendar not belonging to company', async () => {
      const result = await createException(db as any, COMPANY_A, {
        calendar_id: CAL_ID_B, // belongs to company B
        exception_date: '2026-01-26',
        exception_type: 'holiday',
        exception_category: 'national_holiday',
        name: 'Test',
      }, USER_ID, USER_EMAIL);

      expect(result.success).toBe(false);
      expect(result.error).toContain('not found');
    });

    it('rejects non-existent calendar', async () => {
      const result = await createException(db as any, COMPANY_A, {
        calendar_id: 'non-existent',
        exception_date: '2026-01-26',
        exception_type: 'holiday',
        exception_category: 'national_holiday',
        name: 'Test',
      }, USER_ID, USER_EMAIL);

      expect(result.success).toBe(false);
      expect(result.error).toContain('not found');
    });

    it('rejects duplicate exception (same calendar + date + type)', async () => {
      // Create first
      await createException(db as any, COMPANY_A, {
        calendar_id: CAL_ID,
        exception_date: '2026-01-26',
        exception_type: 'holiday',
        exception_category: 'national_holiday',
        name: 'Republic Day',
      }, USER_ID, USER_EMAIL);

      // Try duplicate
      const result = await createException(db as any, COMPANY_A, {
        calendar_id: CAL_ID,
        exception_date: '2026-01-26',
        exception_type: 'holiday',
        exception_category: 'company_holiday',
        name: 'Another Holiday',
      }, USER_ID, USER_EMAIL);

      expect(result.success).toBe(false);
      expect(result.errors!.some(e => e.code === 'duplicate')).toBe(true);
    });

    it('allows same date with different exception type', async () => {
      await createException(db as any, COMPANY_A, {
        calendar_id: CAL_ID,
        exception_date: '2026-01-26',
        exception_type: 'holiday',
        exception_category: 'national_holiday',
        name: 'Republic Day Holiday',
      }, USER_ID, USER_EMAIL);

      const result = await createException(db as any, COMPANY_A, {
        calendar_id: CAL_ID,
        exception_date: '2026-01-26',
        exception_type: 'half_day',
        exception_category: 'national_holiday',
        name: 'Republic Day Half',
      }, USER_ID, USER_EMAIL);

      expect(result.success).toBe(true);
    });

    it('records audit log on create', async () => {
      await createException(db as any, COMPANY_A, {
        calendar_id: CAL_ID,
        exception_date: '2026-08-15',
        exception_type: 'holiday',
        exception_category: 'national_holiday',
        name: 'Independence Day',
      }, USER_ID, USER_EMAIL);

      expect(db.auditLogs.length).toBe(1);
      expect(db.auditLogs[0].action).toBe('calendar.exception_created');
    });
  });



  // ─── GET EXCEPTION ──────────────────────────────────────────────────────────

  describe('getException', () => {
    it('returns exception by ID', async () => {
      const exc = seedException(db);
      const result = await getException(db as any, COMPANY_A, exc.id);
      expect(result).toBeDefined();
      expect(result!.id).toBe(exc.id);
      expect(result!.name).toBe('Republic Day');
    });

    it('returns null for non-existent ID', async () => {
      const result = await getException(db as any, COMPANY_A, 'non-existent');
      expect(result).toBeNull();
    });

    it('returns null for exception from different company', async () => {
      const exc = seedException(db, { company_id: COMPANY_B, calendar_id: CAL_ID_B });
      const result = await getException(db as any, COMPANY_A, exc.id);
      expect(result).toBeNull();
    });
  });

  // ─── UPDATE EXCEPTION ───────────────────────────────────────────────────────

  describe('updateException', () => {
    it('updates exception name', async () => {
      const exc = seedException(db);
      const result = await updateException(db as any, COMPANY_A, exc.id, {
        name: 'Republic Day (Updated)',
      }, USER_ID, USER_EMAIL);

      expect(result.success).toBe(true);
      expect(result.data!.name).toBe('Republic Day (Updated)');
    });

    it('updates exception date', async () => {
      const exc = seedException(db);
      const result = await updateException(db as any, COMPANY_A, exc.id, {
        exception_date: '2026-01-27',
      }, USER_ID, USER_EMAIL);

      expect(result.success).toBe(true);
      expect(result.data!.exception_date).toBe('2026-01-27');
    });

    it('updates exception type and category', async () => {
      const exc = seedException(db);
      const result = await updateException(db as any, COMPANY_A, exc.id, {
        exception_type: 'half_day',
        exception_category: 'company_holiday',
      }, USER_ID, USER_EMAIL);

      expect(result.success).toBe(true);
      expect(result.data!.exception_type).toBe('half_day');
      expect(result.data!.exception_category).toBe('company_holiday');
    });

    it('updates recurring to non-recurring', async () => {
      const exc = seedException(db, { is_recurring: 1, recurrence_type: 'yearly' });
      const result = await updateException(db as any, COMPANY_A, exc.id, {
        is_recurring: false,
      }, USER_ID, USER_EMAIL);

      expect(result.success).toBe(true);
      expect(result.data!.is_recurring).toBe(0);
      expect(result.data!.recurrence_type).toBe('none');
    });

    it('rejects invalid date format on update', async () => {
      const exc = seedException(db);
      const result = await updateException(db as any, COMPANY_A, exc.id, {
        exception_date: 'bad-date',
      }, USER_ID, USER_EMAIL);

      expect(result.success).toBe(false);
      expect(result.errors!.some(e => e.code === 'format')).toBe(true);
    });

    it('rejects invalid exception_type on update', async () => {
      const exc = seedException(db);
      const result = await updateException(db as any, COMPANY_A, exc.id, {
        exception_type: 'bad_type' as any,
      }, USER_ID, USER_EMAIL);

      expect(result.success).toBe(false);
    });

    it('rejects update for non-existent exception', async () => {
      const result = await updateException(db as any, COMPANY_A, 'non-existent', {
        name: 'Test',
      }, USER_ID, USER_EMAIL);

      expect(result.success).toBe(false);
      expect(result.error).toContain('not found');
    });

    it('prevents duplicate on date+type change', async () => {
      seedException(db, { id: 'exc-1', exception_date: '2026-01-26', exception_type: 'holiday' });
      seedException(db, { id: 'exc-2', exception_date: '2026-08-15', exception_type: 'holiday' });

      const result = await updateException(db as any, COMPANY_A, 'exc-2', {
        exception_date: '2026-01-26', // same date as exc-1
      }, USER_ID, USER_EMAIL);

      expect(result.success).toBe(false);
      expect(result.errors!.some(e => e.code === 'duplicate')).toBe(true);
    });

    it('records audit log on update', async () => {
      const exc = seedException(db);
      db.auditLogs = [];
      await updateException(db as any, COMPANY_A, exc.id, { name: 'Updated' }, USER_ID, USER_EMAIL);

      expect(db.auditLogs.length).toBe(1);
      expect(db.auditLogs[0].action).toBe('calendar.exception_updated');
    });
  });

  // ─── DELETE EXCEPTION ───────────────────────────────────────────────────────

  describe('deleteException', () => {
    it('deletes an exception successfully', async () => {
      const exc = seedException(db);
      const result = await deleteException(db as any, COMPANY_A, exc.id, USER_ID, USER_EMAIL);

      expect(result.success).toBe(true);
      expect(db.exceptions.find(e => e.id === exc.id)).toBeUndefined();
    });

    it('returns error for non-existent exception', async () => {
      const result = await deleteException(db as any, COMPANY_A, 'non-existent', USER_ID, USER_EMAIL);
      expect(result.success).toBe(false);
      expect(result.error).toContain('not found');
    });

    it('cannot delete exception from another company', async () => {
      const exc = seedException(db, { company_id: COMPANY_B, calendar_id: CAL_ID_B });
      const result = await deleteException(db as any, COMPANY_A, exc.id, USER_ID, USER_EMAIL);

      expect(result.success).toBe(false);
    });

    it('records audit log on delete', async () => {
      const exc = seedException(db);
      db.auditLogs = [];
      await deleteException(db as any, COMPANY_A, exc.id, USER_ID, USER_EMAIL);

      expect(db.auditLogs.length).toBe(1);
      expect(db.auditLogs[0].action).toBe('calendar.exception_deleted');
    });
  });



  // ─── LIST EXCEPTIONS ────────────────────────────────────────────────────────

  describe('listExceptions', () => {
    beforeEach(() => {
      seedException(db, { id: 'e1', exception_date: '2026-01-26', name: 'Republic Day', exception_type: 'holiday', exception_category: 'national_holiday', is_recurring: 1 });
      seedException(db, { id: 'e2', exception_date: '2026-08-15', name: 'Independence Day', exception_type: 'holiday', exception_category: 'national_holiday', is_recurring: 1 });
      seedException(db, { id: 'e3', exception_date: '2026-10-02', name: 'Gandhi Jayanti', exception_type: 'holiday', exception_category: 'national_holiday', is_recurring: 1 });
      seedException(db, { id: 'e4', exception_date: '2026-07-01', name: 'Plant Maintenance', exception_type: 'holiday', exception_category: 'plant_shutdown', is_recurring: 0 });
      seedException(db, { id: 'e5', exception_date: '2026-12-28', name: 'Makeup Saturday', exception_type: 'working_day', exception_category: 'special_working_day', is_recurring: 0 });
    });

    it('lists all exceptions for a company', async () => {
      const result = await listExceptions(db as any, COMPANY_A);
      expect(result.total).toBe(5);
      expect(result.items.length).toBe(5);
    });

    it('filters by calendar_id', async () => {
      const result = await listExceptions(db as any, COMPANY_A, { calendar_id: CAL_ID });
      expect(result.total).toBe(5);
    });

    it('filters by exception_type', async () => {
      const result = await listExceptions(db as any, COMPANY_A, { exception_type: 'holiday' });
      expect(result.total).toBe(4);
    });

    it('filters by exception_category', async () => {
      const result = await listExceptions(db as any, COMPANY_A, { exception_category: 'national_holiday' });
      expect(result.total).toBe(3);
    });

    it('filters by date range', async () => {
      const result = await listExceptions(db as any, COMPANY_A, { date_from: '2026-07-01', date_to: '2026-12-31' });
      expect(result.total).toBe(4); // July, August, October, December
    });

    it('filters by is_recurring', async () => {
      const result = await listExceptions(db as any, COMPANY_A, { is_recurring: true });
      expect(result.total).toBe(3);
    });

    it('filters non-recurring', async () => {
      const result = await listExceptions(db as any, COMPANY_A, { is_recurring: false });
      expect(result.total).toBe(2);
    });

    it('supports search by name', async () => {
      const result = await listExceptions(db as any, COMPANY_A, { search: 'Independence' });
      expect(result.total).toBe(1);
      expect(result.items[0].name).toBe('Independence Day');
    });

    it('supports pagination', async () => {
      const result = await listExceptions(db as any, COMPANY_A, { page: 1, per_page: 2 });
      expect(result.items.length).toBe(2);
      expect(result.total).toBe(5);
      expect(result.total_pages).toBe(3);
    });

    it('returns empty for different company', async () => {
      const result = await listExceptions(db as any, COMPANY_B);
      expect(result.total).toBe(0);
    });
  });

  // ─── BULK CREATE ────────────────────────────────────────────────────────────

  describe('bulkCreateExceptions', () => {
    it('creates multiple exceptions at once', async () => {
      const result = await bulkCreateExceptions(db as any, COMPANY_A, {
        calendar_id: CAL_ID,
        exceptions: [
          { calendar_id: CAL_ID, exception_date: '2026-01-26', exception_type: 'holiday', exception_category: 'national_holiday', name: 'Republic Day', is_recurring: true },
          { calendar_id: CAL_ID, exception_date: '2026-08-15', exception_type: 'holiday', exception_category: 'national_holiday', name: 'Independence Day', is_recurring: true },
          { calendar_id: CAL_ID, exception_date: '2026-10-02', exception_type: 'holiday', exception_category: 'national_holiday', name: 'Gandhi Jayanti', is_recurring: true },
        ],
      }, USER_ID, USER_EMAIL);

      expect(result.success).toBe(true);
      expect(result.data!.created).toBe(3);
      expect(result.data!.skipped).toBe(0);
      expect(result.data!.errors.length).toBe(0);
    });

    it('skips duplicates in bulk create', async () => {
      // Pre-seed one exception
      seedException(db, { exception_date: '2026-01-26', exception_type: 'holiday' });

      const result = await bulkCreateExceptions(db as any, COMPANY_A, {
        calendar_id: CAL_ID,
        exceptions: [
          { calendar_id: CAL_ID, exception_date: '2026-01-26', exception_type: 'holiday', exception_category: 'national_holiday', name: 'Republic Day' },
          { calendar_id: CAL_ID, exception_date: '2026-08-15', exception_type: 'holiday', exception_category: 'national_holiday', name: 'Independence Day' },
        ],
      }, USER_ID, USER_EMAIL);

      expect(result.success).toBe(true);
      expect(result.data!.created).toBe(1);
      expect(result.data!.skipped).toBe(1);
    });

    it('reports validation errors per entry', async () => {
      const result = await bulkCreateExceptions(db as any, COMPANY_A, {
        calendar_id: CAL_ID,
        exceptions: [
          { calendar_id: CAL_ID, exception_date: 'bad-date', exception_type: 'holiday', exception_category: 'national_holiday', name: 'Bad' },
          { calendar_id: CAL_ID, exception_date: '2026-08-15', exception_type: 'holiday', exception_category: 'national_holiday', name: 'Good' },
        ],
      }, USER_ID, USER_EMAIL);

      expect(result.success).toBe(true);
      expect(result.data!.created).toBe(1);
      expect(result.data!.errors.length).toBe(1);
      expect(result.data!.errors[0].index).toBe(0);
    });

    it('rejects empty exceptions array', async () => {
      const result = await bulkCreateExceptions(db as any, COMPANY_A, {
        calendar_id: CAL_ID,
        exceptions: [],
      }, USER_ID, USER_EMAIL);

      expect(result.success).toBe(false);
    });

    it('rejects calendar from different company', async () => {
      const result = await bulkCreateExceptions(db as any, COMPANY_A, {
        calendar_id: CAL_ID_B, // belongs to company B
        exceptions: [
          { calendar_id: CAL_ID_B, exception_date: '2026-01-26', exception_type: 'holiday', exception_category: 'national_holiday', name: 'Test' },
        ],
      }, USER_ID, USER_EMAIL);

      expect(result.success).toBe(false);
      expect(result.error).toContain('not found');
    });

    it('rejects bulk exceeding max limit', async () => {
      const exceptions = Array.from({ length: 501 }, (_, i) => ({
        calendar_id: CAL_ID,
        exception_date: `2026-01-${String(i % 28 + 1).padStart(2, '0')}`,
        exception_type: 'holiday' as const,
        exception_category: 'company_holiday' as const,
        name: `Holiday ${i}`,
      }));

      const result = await bulkCreateExceptions(db as any, COMPANY_A, {
        calendar_id: CAL_ID,
        exceptions,
      }, USER_ID, USER_EMAIL);

      expect(result.success).toBe(false);
      expect(result.error).toContain('500');
    });

    it('records audit log for bulk create', async () => {
      db.auditLogs = [];
      await bulkCreateExceptions(db as any, COMPANY_A, {
        calendar_id: CAL_ID,
        exceptions: [
          { calendar_id: CAL_ID, exception_date: '2026-01-26', exception_type: 'holiday', exception_category: 'national_holiday', name: 'Test' },
        ],
      }, USER_ID, USER_EMAIL);

      expect(db.auditLogs.some(l => l.action === 'calendar.exceptions_bulk_created')).toBe(true);
    });
  });

  // ─── EXPORT EXCEPTIONS ──────────────────────────────────────────────────────

  describe('exportExceptions', () => {
    beforeEach(() => {
      seedException(db, { id: 'exp1', exception_date: '2026-01-26', name: 'Republic Day' });
      seedException(db, { id: 'exp2', exception_date: '2026-08-15', name: 'Independence Day' });
      seedException(db, { id: 'exp3', exception_date: '2026-12-25', name: 'Christmas' });
    });

    it('exports all exceptions for a calendar', async () => {
      const result = await exportExceptions(db as any, COMPANY_A, CAL_ID, USER_ID, USER_EMAIL);
      expect(result.success).toBe(true);
      expect(result.data!.length).toBe(3);
      expect(result.data![0].exception_date).toBe('2026-01-26');
    });

    it('exports with date range filter', async () => {
      const result = await exportExceptions(db as any, COMPANY_A, CAL_ID, USER_ID, USER_EMAIL, {
        date_from: '2026-06-01', date_to: '2026-12-31',
      });
      expect(result.success).toBe(true);
      expect(result.data!.length).toBe(2);
    });

    it('rejects export for non-existent calendar', async () => {
      const result = await exportExceptions(db as any, COMPANY_A, 'non-existent', USER_ID, USER_EMAIL);
      expect(result.success).toBe(false);
    });

    it('records audit log on export', async () => {
      db.auditLogs = [];
      await exportExceptions(db as any, COMPANY_A, CAL_ID, USER_ID, USER_EMAIL);
      expect(db.auditLogs.some(l => l.action === 'calendar.exceptions_exported')).toBe(true);
    });
  });

  // ─── IMPORT EXCEPTIONS ──────────────────────────────────────────────────────

  describe('importExceptions', () => {
    it('imports exceptions from export format', async () => {
      const data = [
        { exception_date: '2026-01-26', exception_type: 'holiday' as const, exception_category: 'national_holiday' as const, name: 'Republic Day', description: null, is_recurring: true, recurrence_type: 'yearly' as const },
        { exception_date: '2026-08-15', exception_type: 'holiday' as const, exception_category: 'national_holiday' as const, name: 'Independence Day', description: null, is_recurring: true, recurrence_type: 'yearly' as const },
      ];

      const result = await importExceptions(db as any, COMPANY_A, CAL_ID, data, USER_ID, USER_EMAIL);
      expect(result.success).toBe(true);
      expect(result.data!.created).toBe(2);
    });

    it('rejects empty import data', async () => {
      const result = await importExceptions(db as any, COMPANY_A, CAL_ID, [], USER_ID, USER_EMAIL);
      expect(result.success).toBe(false);
    });

    it('records audit log on import', async () => {
      db.auditLogs = [];
      const data = [
        { exception_date: '2026-01-26', exception_type: 'holiday' as const, exception_category: 'national_holiday' as const, name: 'Test', description: null, is_recurring: false, recurrence_type: 'none' as const },
      ];
      await importExceptions(db as any, COMPANY_A, CAL_ID, data, USER_ID, USER_EMAIL);
      expect(db.auditLogs.some(l => l.action === 'calendar.exceptions_imported')).toBe(true);
    });
  });

  // ─── COMPANY ISOLATION ──────────────────────────────────────────────────────

  describe('Company Isolation', () => {
    it('company A cannot see company B exceptions', async () => {
      seedException(db, { company_id: COMPANY_B, calendar_id: CAL_ID_B, name: 'B Holiday' });
      const result = await listExceptions(db as any, COMPANY_A);
      expect(result.items.every(e => e.company_id === COMPANY_A)).toBe(true);
    });

    it('company A cannot delete company B exception', async () => {
      const exc = seedException(db, { company_id: COMPANY_B, calendar_id: CAL_ID_B });
      const result = await deleteException(db as any, COMPANY_A, exc.id, USER_ID, USER_EMAIL);
      expect(result.success).toBe(false);
    });

    it('company A cannot update company B exception', async () => {
      const exc = seedException(db, { company_id: COMPANY_B, calendar_id: CAL_ID_B });
      const result = await updateException(db as any, COMPANY_A, exc.id, { name: 'Hacked' }, USER_ID, USER_EMAIL);
      expect(result.success).toBe(false);
    });

    it('company A cannot create exceptions on company B calendar', async () => {
      const result = await createException(db as any, COMPANY_A, {
        calendar_id: CAL_ID_B,
        exception_date: '2026-01-01',
        exception_type: 'holiday',
        exception_category: 'national_holiday',
        name: 'Hack Attempt',
      }, USER_ID, USER_EMAIL);
      expect(result.success).toBe(false);
    });

    it('company A cannot export company B calendar exceptions', async () => {
      seedException(db, { company_id: COMPANY_B, calendar_id: CAL_ID_B });
      const result = await exportExceptions(db as any, COMPANY_A, CAL_ID_B, USER_ID, USER_EMAIL);
      expect(result.success).toBe(false);
    });
  });

  // ─── EDGE CASES ─────────────────────────────────────────────────────────────

  describe('Edge Cases', () => {
    it('handles description with special characters', async () => {
      const result = await createException(db as any, COMPANY_A, {
        calendar_id: CAL_ID,
        exception_date: '2026-03-14',
        exception_type: 'holiday',
        exception_category: 'festival_holiday',
        name: "Holi (Festival of Colors)",
        description: "Company-wide holiday. Note: don't forget to clean up!",
      }, USER_ID, USER_EMAIL);

      expect(result.success).toBe(true);
      expect(result.data!.description).toContain("don't forget");
    });

    it('trims whitespace from name', async () => {
      const result = await createException(db as any, COMPANY_A, {
        calendar_id: CAL_ID,
        exception_date: '2026-03-14',
        exception_type: 'holiday',
        exception_category: 'festival_holiday',
        name: '  Holi  ',
      }, USER_ID, USER_EMAIL);

      expect(result.success).toBe(true);
      expect(result.data!.name).toBe('Holi');
    });

    it('accepts leap year date Feb 29', async () => {
      const result = await createException(db as any, COMPANY_A, {
        calendar_id: CAL_ID,
        exception_date: '2028-02-29', // 2028 is a leap year
        exception_type: 'holiday',
        exception_category: 'company_holiday',
        name: 'Leap Day Holiday',
      }, USER_ID, USER_EMAIL);

      expect(result.success).toBe(true);
    });

    it('rejects non-leap year Feb 29', async () => {
      const result = await createException(db as any, COMPANY_A, {
        calendar_id: CAL_ID,
        exception_date: '2026-02-29', // 2026 is NOT a leap year
        exception_type: 'holiday',
        exception_category: 'company_holiday',
        name: 'Bad Date',
      }, USER_ID, USER_EMAIL);

      expect(result.success).toBe(false);
    });

    it('supports all valid exception categories', async () => {
      const categories = [
        'national_holiday', 'company_holiday', 'plant_shutdown',
        'maintenance_shutdown', 'festival_holiday', 'emergency_shutdown',
        'special_working_day', 'half_day', 'other',
      ] as const;

      for (let i = 0; i < categories.length; i++) {
        const result = await createException(db as any, COMPANY_A, {
          calendar_id: CAL_ID,
          exception_date: `2026-03-${String(i + 1).padStart(2, '0')}`,
          exception_type: 'holiday',
          exception_category: categories[i],
          name: `Category ${categories[i]}`,
        }, USER_ID, USER_EMAIL);
        expect(result.success).toBe(true);
      }
    });

    it('accepts invalid recurrence_type and rejects', async () => {
      const result = await createException(db as any, COMPANY_A, {
        calendar_id: CAL_ID,
        exception_date: '2026-05-01',
        exception_type: 'holiday',
        exception_category: 'national_holiday',
        name: 'May Day',
        recurrence_type: 'monthly' as any,
      }, USER_ID, USER_EMAIL);

      expect(result.success).toBe(false);
      expect(result.errors!.some(e => e.field === 'recurrence_type')).toBe(true);
    });
  });
});
