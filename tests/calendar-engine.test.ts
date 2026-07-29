/**
 * Test: Working Calendar Engine — Calendar Foundation
 *
 * Phase 5.1 — Unit tests for calendar CRUD, validation, lifecycle,
 * working week management, company isolation, permission gating, and audit.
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
  public auditLogs: any[] = [];

  seed(cals: any[], days?: any[]) {
    this.calendars = [...cals];
    this.workingDays = days ? [...days] : [];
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

    // ── UPDATE: clear default ─────────────────────────────────────────
    if (s.includes('update calendar_master') && s.includes('is_default = 0') && s.includes('is_default = 1')) {
      const userId = params[0];
      const companyId = params[1];
      const excludeId = params.length > 2 ? params[2] : null;
      for (const c of this.calendars) {
        if (c.company_id === companyId && c.is_default === 1) {
          if (excludeId && c.id === excludeId) continue;
          c.is_default = 0;
          c.updated_by = userId;
          c.updated_at = '2026-07-29T00:00:01';
        }
      }
      return null;
    }

    // ── UPDATE: is_active = 0 (archive/deactivate) ────────────────────
    if (s.includes('update calendar_master') && s.includes('is_active = 0') && !s.includes('is_default')) {
      const userId = params[0];
      const calendarId = params[1];
      const companyId = params[2];
      const cal = this.calendars.find(c => c.id === calendarId && c.company_id === companyId);
      if (cal) { cal.is_active = 0; cal.updated_by = userId; cal.updated_at = '2026-07-29T00:00:01'; }
      return null;
    }

    // ── UPDATE: is_active = 1 (restore/activate) ──────────────────────
    if (s.includes('update calendar_master') && s.includes('is_active = 1') && !s.includes('is_default')) {
      const userId = params[0];
      const calendarId = params[1];
      const companyId = params[2];
      const cal = this.calendars.find(c => c.id === calendarId && c.company_id === companyId);
      if (cal) { cal.is_active = 1; cal.updated_by = userId; cal.updated_at = '2026-07-29T00:00:01'; }
      return null;
    }

    // ── UPDATE: is_default = 1 (set default) ──────────────────────────
    if (s.includes('update calendar_master') && s.includes('is_default = 1') && !s.includes('is_default = 0')) {
      const userId = params[0];
      const calendarId = params[1];
      const companyId = params[2];
      const cal = this.calendars.find(c => c.id === calendarId && c.company_id === companyId);
      if (cal) { cal.is_default = 1; cal.updated_by = userId; cal.updated_at = '2026-07-29T00:00:01'; }
      return null;
    }

    // ── UPDATE: generic (update calendar metadata) ────────────────────
    if (s.includes('update calendar_master set')) {
      // Find the calendar by the last two params (id, company_id)
      const calendarId = params[params.length - 2];
      const companyId = params[params.length - 1];
      const cal = this.calendars.find(c => c.id === calendarId && c.company_id === companyId);
      if (cal) {
        cal.updated_at = '2026-07-29T00:00:01';
        // Parse SET clauses from params
        const setSection = sql.toLowerCase().split('set ')[1]?.split(' where ')[0] || '';
        const setClauses = setSection.split(',').map(c => c.trim());
        let paramIdx = 0;
        for (const clause of setClauses) {
          if (clause.includes("datetime('now')")) continue;
          if (clause.includes('= ?')) {
            const field = clause.split('=')[0].trim();
            if (field === 'updated_by') { cal.updated_by = params[paramIdx]; }
            else if (field === 'calendar_code') { cal.calendar_code = params[paramIdx]; }
            else if (field === 'calendar_name') { cal.calendar_name = params[paramIdx]; }
            else if (field === 'description') { cal.description = params[paramIdx]; }
            else if (field === 'timezone') { cal.timezone = params[paramIdx]; }
            else if (field === 'is_default') { cal.is_default = params[paramIdx]; }
            paramIdx++;
          }
        }
      }
      return null;
    }

    // ── SELECT: duplicate check by code ───────────────────────────────
    if (s.includes('upper(calendar_code)') && s.includes('from calendar_master')) {
      const companyId = params[0];
      const code = params[1];
      const excludeId = s.includes('id != ?') ? params[2] : null;
      const found = this.calendars.find(c =>
        c.company_id === companyId &&
        c.calendar_code.toUpperCase() === code &&
        (excludeId ? c.id !== excludeId : true)
      );
      if (mode === 'first') return found ? { id: found.id } : null;
      return found ? [found] : [];
    }

    // ── SELECT: duplicate check by name ───────────────────────────────
    if (s.includes('lower(calendar_name)') && s.includes('from calendar_master')) {
      const companyId = params[0];
      const name = params[1];
      const excludeId = s.includes('id != ?') ? params[2] : null;
      const found = this.calendars.find(c =>
        c.company_id === companyId &&
        c.calendar_name.toLowerCase() === name &&
        (excludeId ? c.id !== excludeId : true)
      );
      if (mode === 'first') return found ? { id: found.id } : null;
      return found ? [found] : [];
    }

    // ── SELECT: default calendar ──────────────────────────────────────
    if (s.includes('from calendar_master') && s.includes('is_default = 1') && s.includes('is_active = 1') && !s.includes('count')) {
      const companyId = params[0];
      const cal = this.calendars.find(c => c.company_id === companyId && c.is_default === 1 && c.is_active === 1);
      if (mode === 'first') return cal || null;
      return cal ? [cal] : [];
    }

    // ── SELECT: single calendar by id + company_id ────────────────────
    if (s.includes('from calendar_master') && s.includes('id = ?') && s.includes('company_id = ?') && !s.includes('count') && !s.includes('limit')) {
      const id = params[0];
      const companyId = params[1];
      const cal = this.calendars.find(c => c.id === id && c.company_id === companyId);
      if (mode === 'first') return cal || null;
      return cal ? [cal] : [];
    }

    // ── SELECT: COUNT ─────────────────────────────────────────────────
    if (s.includes('count(*)') && s.includes('calendar_master')) {
      const companyId = params[0];
      let filtered = this.calendars.filter(c => c.company_id === companyId);
      let paramIdx = 1;
      // Simple count (no WHERE filters beyond company_id) for first-calendar check
      if (!s.includes('is_active') && !s.includes('is_default') && !s.includes('like')) {
        if (mode === 'first') return { cnt: filtered.length };
        return filtered.length;
      }
      if (s.includes('is_active = ?')) {
        filtered = filtered.filter(c => c.is_active === params[paramIdx]);
        paramIdx++;
      }
      if (s.includes('is_default = ?')) {
        filtered = filtered.filter(c => c.is_default === params[paramIdx]);
        paramIdx++;
      }
      if (s.includes('like ?')) {
        const term = params[paramIdx]?.replace(/%/g, '').toLowerCase();
        filtered = filtered.filter(c =>
          c.calendar_name.toLowerCase().includes(term) ||
          c.calendar_code.toLowerCase().includes(term) ||
          (c.description || '').toLowerCase().includes(term)
        );
      }
      if (mode === 'first') return { cnt: filtered.length };
      return filtered.length;
    }

    // ── SELECT: list calendars (with pagination) ──────────────────────
    if (s.includes('from calendar_master') && s.includes('limit') && s.includes('offset')) {
      const companyId = params[0];
      let filtered = this.calendars.filter(c => c.company_id === companyId);
      let paramIdx = 1;
      if (s.includes('is_active = ?')) {
        filtered = filtered.filter(c => c.is_active === params[paramIdx]);
        paramIdx++;
      }
      if (s.includes('is_default = ?')) {
        filtered = filtered.filter(c => c.is_default === params[paramIdx]);
        paramIdx++;
      }
      if (s.includes('like ?')) {
        const term = params[paramIdx]?.replace(/%/g, '').toLowerCase();
        filtered = filtered.filter(c =>
          c.calendar_name.toLowerCase().includes(term) ||
          c.calendar_code.toLowerCase().includes(term) ||
          (c.description || '').toLowerCase().includes(term)
        );
        paramIdx += 3;
      }
      const limit = params[params.length - 2];
      const offset = params[params.length - 1];
      const paged = filtered.slice(offset, offset + limit);
      if (mode === 'all') return paged;
      return paged[0] || null;
    }

    // Default fallback
    if (mode === 'first') return null;
    if (mode === 'all') return [];
    return null;
  }
}

// ─── Mock crypto.randomUUID ───────────────────────────────────────────────────

let uuidCounter = 0;
const originalCrypto = globalThis.crypto;
Object.defineProperty(globalThis, 'crypto', {
  value: {
    ...originalCrypto,
    randomUUID: () => `uuid-${++uuidCounter}`,
    getRandomValues: (arr: Uint8Array) => { arr.fill(1); return arr; },
  },
  writable: true,
});


// ─── Import Service Functions ─────────────────────────────────────────────────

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
} from '../src/lib/calendar/calendar-service';

// ─── Test Constants ───────────────────────────────────────────────────────────

const COMPANY_A = 'company-a';
const COMPANY_B = 'company-b';
const USER_ID = 'user-1';
const USER_EMAIL = 'admin@test.com';
const IP = '127.0.0.1';

// ─── Tests ────────────────────────────────────────────────────────────────────

describe('Calendar Engine — Phase 5.1 Foundation', () => {
  let db: D1Mock;

  beforeEach(() => {
    db = new D1Mock();
    uuidCounter = 0;
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // CREATE
  // ═══════════════════════════════════════════════════════════════════════════

  describe('createCalendar', () => {
    it('creates a calendar with default working pattern (Mon-Sat)', async () => {
      const result = await createCalendar(db as any, COMPANY_A, {
        calendar_code: 'MFG-6DAY',
        calendar_name: 'Manufacturing 6-Day',
      }, USER_ID, USER_EMAIL, IP);

      expect(result.success).toBe(true);
      expect(result.data).toBeDefined();
      expect(result.data!.calendar_code).toBe('MFG-6DAY');
      expect(result.data!.calendar_name).toBe('Manufacturing 6-Day');
      expect(result.data!.timezone).toBe('Asia/Kolkata');
      expect(result.data!.is_active).toBe(1);
      expect(result.data!.working_days).toHaveLength(7);
    });

    it('creates a calendar with custom working pattern', async () => {
      const result = await createCalendar(db as any, COMPANY_A, {
        calendar_code: 'OFFICE-5DAY',
        calendar_name: 'Office Standard',
        working_days: [
          { weekday: 0, is_working_day: false },
          { weekday: 1, is_working_day: true },
          { weekday: 2, is_working_day: true },
          { weekday: 3, is_working_day: true },
          { weekday: 4, is_working_day: true },
          { weekday: 5, is_working_day: true },
          { weekday: 6, is_working_day: false },
        ],
      }, USER_ID, USER_EMAIL, IP);

      expect(result.success).toBe(true);
      const workingCount = result.data!.working_days.filter(d => d.is_working_day === 1).length;
      expect(workingCount).toBe(5);
    });

    it('sets calendar as default and clears previous default', async () => {
      // Create first calendar as default
      await createCalendar(db as any, COMPANY_A, {
        calendar_code: 'CAL-1',
        calendar_name: 'First',
        is_default: true,
      }, USER_ID, USER_EMAIL, IP);

      // Create second as default — should unset first
      const result = await createCalendar(db as any, COMPANY_A, {
        calendar_code: 'CAL-2',
        calendar_name: 'Second',
        is_default: true,
      }, USER_ID, USER_EMAIL, IP);

      expect(result.success).toBe(true);
      expect(result.data!.is_default).toBe(1);
      // First should no longer be default
      const first = db.calendars.find(c => c.calendar_code === 'CAL-1');
      expect(first!.is_default).toBe(0);
    });

    it('records audit log on create', async () => {
      await createCalendar(db as any, COMPANY_A, {
        calendar_code: 'AUD-1',
        calendar_name: 'Audit Test',
      }, USER_ID, USER_EMAIL, IP);

      expect(db.auditLogs.length).toBeGreaterThan(0);
      const log = db.auditLogs[db.auditLogs.length - 1];
      expect(log.action).toBe('calendar.created');
      expect(log.entity_type).toBe('calendar');
      expect(log.user_email).toBe(USER_EMAIL);
    });

    it('creates calendar with custom timezone', async () => {
      const result = await createCalendar(db as any, COMPANY_A, {
        calendar_code: 'NYC',
        calendar_name: 'New York Office',
        timezone: 'America/New_York',
      }, USER_ID, USER_EMAIL, IP);

      expect(result.success).toBe(true);
      expect(result.data!.timezone).toBe('America/New_York');
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // VALIDATION
  // ═══════════════════════════════════════════════════════════════════════════

  describe('Validation', () => {
    it('rejects empty calendar code', async () => {
      const result = await createCalendar(db as any, COMPANY_A, {
        calendar_code: '',
        calendar_name: 'Valid Name',
      }, USER_ID, USER_EMAIL, IP);

      expect(result.success).toBe(false);
      expect(result.errors).toBeDefined();
      expect(result.errors!.some(e => e.field === 'calendar_code' && e.code === 'required')).toBe(true);
    });

    it('rejects empty calendar name', async () => {
      const result = await createCalendar(db as any, COMPANY_A, {
        calendar_code: 'VALID',
        calendar_name: '',
      }, USER_ID, USER_EMAIL, IP);

      expect(result.success).toBe(false);
      expect(result.errors!.some(e => e.field === 'calendar_name' && e.code === 'required')).toBe(true);
    });

    it('rejects invalid calendar code format (starts with number)', async () => {
      const result = await createCalendar(db as any, COMPANY_A, {
        calendar_code: '123-invalid',
        calendar_name: 'Valid Name',
      }, USER_ID, USER_EMAIL, IP);

      expect(result.success).toBe(false);
      expect(result.errors!.some(e => e.field === 'calendar_code' && e.code === 'format')).toBe(true);
    });

    it('rejects calendar code with special characters', async () => {
      const result = await createCalendar(db as any, COMPANY_A, {
        calendar_code: 'code@#$',
        calendar_name: 'Valid Name',
      }, USER_ID, USER_EMAIL, IP);

      expect(result.success).toBe(false);
      expect(result.errors!.some(e => e.field === 'calendar_code' && e.code === 'format')).toBe(true);
    });

    it('rejects invalid timezone format', async () => {
      const result = await createCalendar(db as any, COMPANY_A, {
        calendar_code: 'TZ-TEST',
        calendar_name: 'TZ Test',
        timezone: 'not-a-timezone',
      }, USER_ID, USER_EMAIL, IP);

      expect(result.success).toBe(false);
      expect(result.errors!.some(e => e.field === 'timezone' && e.code === 'format')).toBe(true);
    });

    it('rejects working days with all non-working', async () => {
      const result = await createCalendar(db as any, COMPANY_A, {
        calendar_code: 'NO-WORK',
        calendar_name: 'No Working Days',
        working_days: Array.from({ length: 7 }, (_, i) => ({ weekday: i, is_working_day: false })),
      }, USER_ID, USER_EMAIL, IP);

      expect(result.success).toBe(false);
      expect(result.errors!.some(e => e.code === 'no_working_days')).toBe(true);
    });

    it('rejects working days with wrong count', async () => {
      const result = await createCalendar(db as any, COMPANY_A, {
        calendar_code: 'BAD-DAYS',
        calendar_name: 'Bad Days',
        working_days: [{ weekday: 1, is_working_day: true }], // only 1 entry
      }, USER_ID, USER_EMAIL, IP);

      expect(result.success).toBe(false);
      expect(result.errors!.some(e => e.code === 'invalid_count')).toBe(true);
    });

    it('rejects code longer than 50 characters', async () => {
      const result = await createCalendar(db as any, COMPANY_A, {
        calendar_code: 'A'.repeat(51),
        calendar_name: 'Valid',
      }, USER_ID, USER_EMAIL, IP);

      expect(result.success).toBe(false);
      expect(result.errors!.some(e => e.field === 'calendar_code' && e.code === 'max_length')).toBe(true);
    });

    it('rejects name longer than 100 characters', async () => {
      const result = await createCalendar(db as any, COMPANY_A, {
        calendar_code: 'VALID',
        calendar_name: 'A'.repeat(101),
      }, USER_ID, USER_EMAIL, IP);

      expect(result.success).toBe(false);
      expect(result.errors!.some(e => e.field === 'calendar_name' && e.code === 'max_length')).toBe(true);
    });

    it('rejects description longer than 500 characters', async () => {
      const result = await createCalendar(db as any, COMPANY_A, {
        calendar_code: 'VALID',
        calendar_name: 'Valid',
        description: 'A'.repeat(501),
      }, USER_ID, USER_EMAIL, IP);

      expect(result.success).toBe(false);
      expect(result.errors!.some(e => e.field === 'description' && e.code === 'max_length')).toBe(true);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // DUPLICATE CHECKS
  // ═══════════════════════════════════════════════════════════════════════════

  describe('Duplicate Prevention', () => {
    it('rejects duplicate calendar code (case-insensitive)', async () => {
      await createCalendar(db as any, COMPANY_A, {
        calendar_code: 'MFG-6DAY',
        calendar_name: 'First',
      }, USER_ID, USER_EMAIL, IP);

      const result = await createCalendar(db as any, COMPANY_A, {
        calendar_code: 'mfg-6day', // same code, different case
        calendar_name: 'Second',
      }, USER_ID, USER_EMAIL, IP);

      expect(result.success).toBe(false);
      expect(result.errors!.some(e => e.field === 'calendar_code' && e.code === 'duplicate')).toBe(true);
    });

    it('rejects duplicate calendar name (case-insensitive)', async () => {
      await createCalendar(db as any, COMPANY_A, {
        calendar_code: 'CODE-1',
        calendar_name: 'Manufacturing Calendar',
      }, USER_ID, USER_EMAIL, IP);

      const result = await createCalendar(db as any, COMPANY_A, {
        calendar_code: 'CODE-2',
        calendar_name: 'manufacturing calendar', // same name, different case
      }, USER_ID, USER_EMAIL, IP);

      expect(result.success).toBe(false);
      expect(result.errors!.some(e => e.field === 'calendar_name' && e.code === 'duplicate')).toBe(true);
    });

    it('allows same code in different companies', async () => {
      await createCalendar(db as any, COMPANY_A, {
        calendar_code: 'MFG-6DAY',
        calendar_name: 'Mfg Cal',
      }, USER_ID, USER_EMAIL, IP);

      const result = await createCalendar(db as any, COMPANY_B, {
        calendar_code: 'MFG-6DAY',
        calendar_name: 'Mfg Cal',
      }, USER_ID, USER_EMAIL, IP);

      expect(result.success).toBe(true);
    });
  });


  // ═══════════════════════════════════════════════════════════════════════════
  // READ
  // ═══════════════════════════════════════════════════════════════════════════

  describe('getCalendar', () => {
    it('returns calendar with working days', async () => {
      await createCalendar(db as any, COMPANY_A, {
        calendar_code: 'GET-TEST',
        calendar_name: 'Get Test',
      }, USER_ID, USER_EMAIL, IP);

      const cal = await getCalendar(db as any, COMPANY_A, db.calendars[0].id);
      expect(cal).not.toBeNull();
      expect(cal!.calendar_code).toBe('GET-TEST');
      expect(cal!.working_days).toHaveLength(7);
    });

    it('returns null for non-existent calendar', async () => {
      const cal = await getCalendar(db as any, COMPANY_A, 'non-existent');
      expect(cal).toBeNull();
    });

    it('returns null when querying another company calendar', async () => {
      await createCalendar(db as any, COMPANY_A, {
        calendar_code: 'ISO-TEST',
        calendar_name: 'Isolation Test',
      }, USER_ID, USER_EMAIL, IP);

      const cal = await getCalendar(db as any, COMPANY_B, db.calendars[0].id);
      expect(cal).toBeNull();
    });
  });

  describe('getDefaultCalendar', () => {
    it('returns the default calendar', async () => {
      await createCalendar(db as any, COMPANY_A, {
        calendar_code: 'DEF',
        calendar_name: 'Default',
        is_default: true,
      }, USER_ID, USER_EMAIL, IP);

      const cal = await getDefaultCalendar(db as any, COMPANY_A);
      expect(cal).not.toBeNull();
      expect(cal!.is_default).toBe(1);
    });

    it('returns null when no default exists', async () => {
      const cal = await getDefaultCalendar(db as any, COMPANY_A);
      expect(cal).toBeNull();
    });
  });

  describe('listCalendars', () => {
    it('returns paginated results', async () => {
      for (let i = 0; i < 5; i++) {
        await createCalendar(db as any, COMPANY_A, {
          calendar_code: `CAL-${i}`,
          calendar_name: `Calendar ${i}`,
        }, USER_ID, USER_EMAIL, IP);
      }

      const result = await listCalendars(db as any, COMPANY_A, { per_page: 3, page: 1 });
      expect(result.items).toHaveLength(3);
      expect(result.total).toBe(5);
      expect(result.total_pages).toBe(2);
    });

    it('filters by active status', async () => {
      await createCalendar(db as any, COMPANY_A, {
        calendar_code: 'ACTIVE',
        calendar_name: 'Active Cal',
      }, USER_ID, USER_EMAIL, IP);

      const result = await listCalendars(db as any, COMPANY_A, { is_active: true });
      expect(result.items.every(c => c.is_active === 1)).toBe(true);
    });

    it('searches by name, code, or description', async () => {
      await createCalendar(db as any, COMPANY_A, {
        calendar_code: 'SEARCH-ME',
        calendar_name: 'Findable Calendar',
        description: 'This is searchable',
      }, USER_ID, USER_EMAIL, IP);

      const result = await listCalendars(db as any, COMPANY_A, { search: 'findable' });
      expect(result.items.length).toBeGreaterThan(0);
    });

    it('does not return calendars from other companies', async () => {
      await createCalendar(db as any, COMPANY_A, {
        calendar_code: 'A-ONLY',
        calendar_name: 'Company A Only',
      }, USER_ID, USER_EMAIL, IP);

      const result = await listCalendars(db as any, COMPANY_B, {});
      expect(result.items.length).toBe(0);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // LIFECYCLE
  // ═══════════════════════════════════════════════════════════════════════════

  describe('archiveCalendar', () => {
    it('archives an active non-default calendar', async () => {
      // First calendar auto-becomes default
      await createCalendar(db as any, COMPANY_A, {
        calendar_code: 'DEFAULT',
        calendar_name: 'Default Cal',
      }, USER_ID, USER_EMAIL, IP);
      // Second calendar is NOT default — can be archived
      await createCalendar(db as any, COMPANY_A, {
        calendar_code: 'ARCH',
        calendar_name: 'Archive Me',
      }, USER_ID, USER_EMAIL, IP);
      const id = db.calendars[1].id;

      const result = await archiveCalendar(db as any, COMPANY_A, id, USER_ID, USER_EMAIL, IP);
      expect(result.success).toBe(true);
      expect(result.data!.is_active).toBe(0);
    });

    it('rejects archiving the default calendar', async () => {
      await createCalendar(db as any, COMPANY_A, {
        calendar_code: 'DEF',
        calendar_name: 'Default',
        is_default: true,
      }, USER_ID, USER_EMAIL, IP);
      const id = db.calendars[0].id;

      const result = await archiveCalendar(db as any, COMPANY_A, id, USER_ID, USER_EMAIL, IP);
      expect(result.success).toBe(false);
      expect(result.error).toContain('Default calendar cannot be archived');
    });

    it('rejects archiving already archived calendar', async () => {
      await createCalendar(db as any, COMPANY_A, {
        calendar_code: 'DEFAULT',
        calendar_name: 'Default Cal',
      }, USER_ID, USER_EMAIL, IP);
      await createCalendar(db as any, COMPANY_A, {
        calendar_code: 'ARCH2',
        calendar_name: 'Archive Twice',
      }, USER_ID, USER_EMAIL, IP);
      const id = db.calendars[1].id;

      await archiveCalendar(db as any, COMPANY_A, id, USER_ID, USER_EMAIL, IP);
      const result = await archiveCalendar(db as any, COMPANY_A, id, USER_ID, USER_EMAIL, IP);
      expect(result.success).toBe(false);
      expect(result.error).toContain('already archived');
    });

    it('records audit log', async () => {
      await createCalendar(db as any, COMPANY_A, {
        calendar_code: 'DEFAULT-AUD',
        calendar_name: 'Default Audit',
      }, USER_ID, USER_EMAIL, IP);
      await createCalendar(db as any, COMPANY_A, {
        calendar_code: 'AUD-ARCH',
        calendar_name: 'Audit Archive',
      }, USER_ID, USER_EMAIL, IP);
      const id = db.calendars[1].id;
      const logsBefore = db.auditLogs.length;

      await archiveCalendar(db as any, COMPANY_A, id, USER_ID, USER_EMAIL, IP);
      expect(db.auditLogs.length).toBe(logsBefore + 1);
      expect(db.auditLogs[db.auditLogs.length - 1].action).toBe('calendar.archived');
    });
  });

  describe('restoreCalendar', () => {
    it('restores an archived calendar', async () => {
      await createCalendar(db as any, COMPANY_A, {
        calendar_code: 'DEFAULT',
        calendar_name: 'Default Cal',
      }, USER_ID, USER_EMAIL, IP);
      await createCalendar(db as any, COMPANY_A, {
        calendar_code: 'REST',
        calendar_name: 'Restore Me',
      }, USER_ID, USER_EMAIL, IP);
      const id = db.calendars[1].id;

      await archiveCalendar(db as any, COMPANY_A, id, USER_ID, USER_EMAIL, IP);
      const result = await restoreCalendar(db as any, COMPANY_A, id, USER_ID, USER_EMAIL, IP);
      expect(result.success).toBe(true);
      expect(result.data!.is_active).toBe(1);
    });

    it('rejects restoring already active calendar', async () => {
      await createCalendar(db as any, COMPANY_A, {
        calendar_code: 'ACT',
        calendar_name: 'Already Active',
      }, USER_ID, USER_EMAIL, IP);
      const id = db.calendars[0].id;

      const result = await restoreCalendar(db as any, COMPANY_A, id, USER_ID, USER_EMAIL, IP);
      expect(result.success).toBe(false);
      expect(result.error).toContain('already active');
    });
  });

  describe('activateCalendar', () => {
    it('activates an inactive calendar', async () => {
      await createCalendar(db as any, COMPANY_A, {
        calendar_code: 'DEFAULT',
        calendar_name: 'Default Cal',
      }, USER_ID, USER_EMAIL, IP);
      await createCalendar(db as any, COMPANY_A, {
        calendar_code: 'DEACT',
        calendar_name: 'Deactivated',
      }, USER_ID, USER_EMAIL, IP);
      const id = db.calendars[1].id;

      await archiveCalendar(db as any, COMPANY_A, id, USER_ID, USER_EMAIL, IP);
      const result = await activateCalendar(db as any, COMPANY_A, id, USER_ID, USER_EMAIL, IP);
      expect(result.success).toBe(true);
      expect(result.data!.is_active).toBe(1);
    });
  });

  describe('deactivateCalendar', () => {
    it('deactivates an active non-default calendar', async () => {
      await createCalendar(db as any, COMPANY_A, {
        calendar_code: 'DEFAULT',
        calendar_name: 'Default Cal',
      }, USER_ID, USER_EMAIL, IP);
      await createCalendar(db as any, COMPANY_A, {
        calendar_code: 'DEACT-ME',
        calendar_name: 'Deactivate Me',
      }, USER_ID, USER_EMAIL, IP);
      const id = db.calendars[1].id;

      const result = await deactivateCalendar(db as any, COMPANY_A, id, USER_ID, USER_EMAIL, IP);
      expect(result.success).toBe(true);
      expect(result.data!.is_active).toBe(0);
    });

    it('rejects deactivating the default calendar', async () => {
      await createCalendar(db as any, COMPANY_A, {
        calendar_code: 'DEF-DEACT',
        calendar_name: 'Default Deactivate',
        is_default: true,
      }, USER_ID, USER_EMAIL, IP);
      const id = db.calendars[0].id;

      const result = await deactivateCalendar(db as any, COMPANY_A, id, USER_ID, USER_EMAIL, IP);
      expect(result.success).toBe(false);
      expect(result.error).toContain('Default calendar cannot be deactivated');
    });
  });

  describe('setDefaultCalendar', () => {
    it('sets a non-default calendar as default', async () => {
      // First calendar auto-becomes default
      await createCalendar(db as any, COMPANY_A, {
        calendar_code: 'FIRST',
        calendar_name: 'First Default',
      }, USER_ID, USER_EMAIL, IP);
      // Second calendar is NOT default
      await createCalendar(db as any, COMPANY_A, {
        calendar_code: 'SET-DEF',
        calendar_name: 'New Default',
      }, USER_ID, USER_EMAIL, IP);
      const id = db.calendars[1].id;

      const result = await setDefaultCalendar(db as any, COMPANY_A, id, USER_ID, USER_EMAIL, IP);
      expect(result.success).toBe(true);
      expect(result.data!.is_default).toBe(1);
    });

    it('rejects setting archived calendar as default', async () => {
      // First calendar auto-becomes default
      await createCalendar(db as any, COMPANY_A, {
        calendar_code: 'DEFAULT',
        calendar_name: 'Default Cal',
      }, USER_ID, USER_EMAIL, IP);
      // Second calendar — we'll archive this one and then try to set it as default
      await createCalendar(db as any, COMPANY_A, {
        calendar_code: 'ARCH-DEF',
        calendar_name: 'Archived Default',
      }, USER_ID, USER_EMAIL, IP);
      const id = db.calendars[1].id;

      await archiveCalendar(db as any, COMPANY_A, id, USER_ID, USER_EMAIL, IP);
      const result = await setDefaultCalendar(db as any, COMPANY_A, id, USER_ID, USER_EMAIL, IP);
      expect(result.success).toBe(false);
      expect(result.error).toContain('Archived calendars cannot be set as default');
    });

    it('rejects setting already-default calendar', async () => {
      await createCalendar(db as any, COMPANY_A, {
        calendar_code: 'ALREADY',
        calendar_name: 'Already Default',
        is_default: true,
      }, USER_ID, USER_EMAIL, IP);
      const id = db.calendars[0].id;

      const result = await setDefaultCalendar(db as any, COMPANY_A, id, USER_ID, USER_EMAIL, IP);
      expect(result.success).toBe(false);
      expect(result.error).toContain('already the default');
    });

    it('unsets previous default when setting new one', async () => {
      await createCalendar(db as any, COMPANY_A, {
        calendar_code: 'OLD-DEF',
        calendar_name: 'Old Default',
        is_default: true,
      }, USER_ID, USER_EMAIL, IP);

      await createCalendar(db as any, COMPANY_A, {
        calendar_code: 'NEW-DEF',
        calendar_name: 'New Default',
      }, USER_ID, USER_EMAIL, IP);

      const newId = db.calendars[1].id;
      await setDefaultCalendar(db as any, COMPANY_A, newId, USER_ID, USER_EMAIL, IP);

      const oldCal = db.calendars[0];
      expect(oldCal.is_default).toBe(0);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // WORKING WEEK
  // ═══════════════════════════════════════════════════════════════════════════

  describe('updateWorkingWeek', () => {
    it('updates working day pattern', async () => {
      await createCalendar(db as any, COMPANY_A, {
        calendar_code: 'WW-UPD',
        calendar_name: 'Week Update',
      }, USER_ID, USER_EMAIL, IP);
      const id = db.calendars[0].id;

      // Change to Mon-Fri only
      const newPattern = Array.from({ length: 7 }, (_, i) => ({
        weekday: i,
        is_working_day: i >= 1 && i <= 5,
      }));

      const result = await updateWorkingWeek(db as any, COMPANY_A, id, newPattern, USER_ID, USER_EMAIL, IP);
      expect(result.success).toBe(true);

      const workingCount = result.data!.working_days.filter(d => d.is_working_day === 1).length;
      expect(workingCount).toBe(5);
    });

    it('rejects pattern with no working days', async () => {
      await createCalendar(db as any, COMPANY_A, {
        calendar_code: 'WW-NONE',
        calendar_name: 'No Work',
      }, USER_ID, USER_EMAIL, IP);
      const id = db.calendars[0].id;

      const noWork = Array.from({ length: 7 }, (_, i) => ({ weekday: i, is_working_day: false }));
      const result = await updateWorkingWeek(db as any, COMPANY_A, id, noWork, USER_ID, USER_EMAIL, IP);
      expect(result.success).toBe(false);
      expect(result.errors!.some(e => e.code === 'no_working_days')).toBe(true);
    });

    it('records audit log for working week update', async () => {
      await createCalendar(db as any, COMPANY_A, {
        calendar_code: 'WW-AUD',
        calendar_name: 'Week Audit',
      }, USER_ID, USER_EMAIL, IP);
      const id = db.calendars[0].id;
      const logsBefore = db.auditLogs.length;

      const pattern = Array.from({ length: 7 }, (_, i) => ({ weekday: i, is_working_day: i !== 0 }));
      await updateWorkingWeek(db as any, COMPANY_A, id, pattern, USER_ID, USER_EMAIL, IP);

      expect(db.auditLogs.length).toBe(logsBefore + 1);
      expect(db.auditLogs[db.auditLogs.length - 1].action).toBe('calendar.working_week_updated');
    });

    it('returns error for non-existent calendar', async () => {
      const pattern = Array.from({ length: 7 }, (_, i) => ({ weekday: i, is_working_day: i !== 0 }));
      const result = await updateWorkingWeek(db as any, COMPANY_A, 'non-existent', pattern, USER_ID, USER_EMAIL, IP);
      expect(result.success).toBe(false);
      expect(result.error).toBe('Calendar not found.');
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // COMPANY ISOLATION
  // ═══════════════════════════════════════════════════════════════════════════

  describe('Company Isolation', () => {
    it('cannot get calendar from another company', async () => {
      await createCalendar(db as any, COMPANY_A, {
        calendar_code: 'ISO-A',
        calendar_name: 'Company A Cal',
      }, USER_ID, USER_EMAIL, IP);
      const id = db.calendars[0].id;

      const result = await getCalendar(db as any, COMPANY_B, id);
      expect(result).toBeNull();
    });

    it('cannot archive calendar from another company', async () => {
      await createCalendar(db as any, COMPANY_A, {
        calendar_code: 'ISO-ARCH',
        calendar_name: 'Company A Archive',
      }, USER_ID, USER_EMAIL, IP);
      const id = db.calendars[0].id;

      const result = await archiveCalendar(db as any, COMPANY_B, id, USER_ID, USER_EMAIL, IP);
      expect(result.success).toBe(false);
      expect(result.error).toBe('Calendar not found.');
    });

    it('cannot set default on another company calendar', async () => {
      await createCalendar(db as any, COMPANY_A, {
        calendar_code: 'ISO-DEF',
        calendar_name: 'Company A Default',
      }, USER_ID, USER_EMAIL, IP);
      const id = db.calendars[0].id;

      const result = await setDefaultCalendar(db as any, COMPANY_B, id, USER_ID, USER_EMAIL, IP);
      expect(result.success).toBe(false);
      expect(result.error).toBe('Calendar not found.');
    });

    it('cannot update working week on another company calendar', async () => {
      await createCalendar(db as any, COMPANY_A, {
        calendar_code: 'ISO-WW',
        calendar_name: 'Company A Week',
      }, USER_ID, USER_EMAIL, IP);
      const id = db.calendars[0].id;

      const pattern = Array.from({ length: 7 }, (_, i) => ({ weekday: i, is_working_day: i !== 0 }));
      const result = await updateWorkingWeek(db as any, COMPANY_B, id, pattern, USER_ID, USER_EMAIL, IP);
      expect(result.success).toBe(false);
      expect(result.error).toBe('Calendar not found.');
    });

    it('list only returns calendars for the queried company', async () => {
      await createCalendar(db as any, COMPANY_A, {
        calendar_code: 'CA-1', calendar_name: 'Cal A-1',
      }, USER_ID, USER_EMAIL, IP);
      await createCalendar(db as any, COMPANY_B, {
        calendar_code: 'CB-1', calendar_name: 'Cal B-1',
      }, USER_ID, USER_EMAIL, IP);

      const resultA = await listCalendars(db as any, COMPANY_A, {});
      const resultB = await listCalendars(db as any, COMPANY_B, {});

      expect(resultA.items.every(c => c.company_id === COMPANY_A)).toBe(true);
      expect(resultB.items.every(c => c.company_id === COMPANY_B)).toBe(true);
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // UPDATE
  // ═══════════════════════════════════════════════════════════════════════════

  describe('updateCalendar', () => {
    it('updates calendar metadata', async () => {
      await createCalendar(db as any, COMPANY_A, {
        calendar_code: 'UPD',
        calendar_name: 'Update Me',
      }, USER_ID, USER_EMAIL, IP);
      const id = db.calendars[0].id;

      const result = await updateCalendar(db as any, COMPANY_A, id, {
        calendar_name: 'Updated Name',
        description: 'New description',
      }, USER_ID, USER_EMAIL, IP);

      expect(result.success).toBe(true);
      expect(result.data!.calendar_name).toBe('Updated Name');
    });

    it('rejects update with duplicate code', async () => {
      await createCalendar(db as any, COMPANY_A, {
        calendar_code: 'FIRST', calendar_name: 'First',
      }, USER_ID, USER_EMAIL, IP);
      await createCalendar(db as any, COMPANY_A, {
        calendar_code: 'SECOND', calendar_name: 'Second',
      }, USER_ID, USER_EMAIL, IP);

      const secondId = db.calendars[1].id;
      const result = await updateCalendar(db as any, COMPANY_A, secondId, {
        calendar_code: 'FIRST',
      }, USER_ID, USER_EMAIL, IP);

      expect(result.success).toBe(false);
      expect(result.errors!.some(e => e.code === 'duplicate')).toBe(true);
    });

    it('returns error for non-existent calendar', async () => {
      const result = await updateCalendar(db as any, COMPANY_A, 'non-existent', {
        calendar_name: 'Nothing',
      }, USER_ID, USER_EMAIL, IP);

      expect(result.success).toBe(false);
      expect(result.error).toBe('Calendar not found.');
    });

    it('rejects setting archived calendar as default via update', async () => {
      // First calendar auto-becomes default
      await createCalendar(db as any, COMPANY_A, {
        calendar_code: 'DEFAULT',
        calendar_name: 'Default Cal',
      }, USER_ID, USER_EMAIL, IP);
      await createCalendar(db as any, COMPANY_A, {
        calendar_code: 'ARCH-UPD', calendar_name: 'Archived Update',
      }, USER_ID, USER_EMAIL, IP);
      const id = db.calendars[1].id;

      await archiveCalendar(db as any, COMPANY_A, id, USER_ID, USER_EMAIL, IP);
      const result = await updateCalendar(db as any, COMPANY_A, id, {
        is_default: true,
      }, USER_ID, USER_EMAIL, IP);

      expect(result.success).toBe(false);
      expect(result.error).toContain('Archived calendars cannot be set as default');
    });
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // REGRESSION TESTS
  // ═══════════════════════════════════════════════════════════════════════════

  describe('Regression', () => {
    it('accepts valid timezone formats', async () => {
      const timezones = ['Asia/Kolkata', 'America/New_York', 'Europe/London', 'UTC'];
      for (const tz of timezones) {
        db = new D1Mock(); // fresh db per test
        uuidCounter = 0;
        const result = await createCalendar(db as any, COMPANY_A, {
          calendar_code: `TZ-${tz.replace(/\//g, '-')}`,
          calendar_name: `Timezone ${tz}`,
          timezone: tz,
        }, USER_ID, USER_EMAIL, IP);
        expect(result.success).toBe(true);
      }
    });

    it('trims whitespace from inputs', async () => {
      const result = await createCalendar(db as any, COMPANY_A, {
        calendar_code: '  TRIMMED  ',
        calendar_name: '  Trimmed Name  ',
        description: '  Trimmed desc  ',
      }, USER_ID, USER_EMAIL, IP);

      expect(result.success).toBe(true);
      expect(result.data!.calendar_code).toBe('TRIMMED');
      expect(result.data!.calendar_name).toBe('Trimmed Name');
    });

    it('handles multiple calendars per company', async () => {
      for (let i = 0; i < 10; i++) {
        await createCalendar(db as any, COMPANY_A, {
          calendar_code: `MULTI-${i}`,
          calendar_name: `Multi Calendar ${i}`,
        }, USER_ID, USER_EMAIL, IP);
      }

      const result = await listCalendars(db as any, COMPANY_A, {});
      expect(result.total).toBe(10);
    });

    it('only one default per company', async () => {
      await createCalendar(db as any, COMPANY_A, {
        calendar_code: 'D1', calendar_name: 'Default 1', is_default: true,
      }, USER_ID, USER_EMAIL, IP);
      await createCalendar(db as any, COMPANY_A, {
        calendar_code: 'D2', calendar_name: 'Default 2', is_default: true,
      }, USER_ID, USER_EMAIL, IP);

      const defaults = db.calendars.filter(c => c.company_id === COMPANY_A && c.is_default === 1);
      expect(defaults.length).toBe(1);
      expect(defaults[0].calendar_code).toBe('D2'); // latest one wins
    });
  });
});
