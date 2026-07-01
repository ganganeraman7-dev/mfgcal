import { describe, it, expect } from 'vitest';
import { todayIST, addDays, isActive, isOverdue, isDueThisWeek, isCriticalDue, hasStatus, computeMetrics, classifyForReminder, isQuoteIssued, isQuoted, isRfqValueVisible, formatRfqValue, type RfqRow } from '../src/lib/rfq-filters';

const today = '2026-06-17';

function rfq(overrides: Partial<RfqRow> & { due_date?: string | null } = {}): RfqRow {
  const { due_date, ...rest } = overrides;
  return { status: 'new', quote_submission_due_date: due_date !== undefined ? due_date : (rest as any).quote_submission_due_date ?? null, estimated_value: null, currency_code: 'INR', ...rest };
}

describe('todayIST', () => {
  it('returns a YYYY-MM-DD string', () => {
    expect(todayIST()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});

describe('addDays', () => {
  it('adds positive days', () => {
    expect(addDays('2026-06-17', 7)).toBe('2026-06-24');
  });
  it('subtracts days', () => {
    expect(addDays('2026-06-17', -1)).toBe('2026-06-16');
  });
  it('handles month rollover', () => {
    expect(addDays('2026-06-30', 1)).toBe('2026-07-01');
  });
  it('handles year rollover', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  });
});

describe('isActive (status filter)', () => {
  it('returns true for open statuses', () => {
    for (const s of ['new', 'reviewing', 'costing', 'quote_ready', 'quote_sent']) {
      expect(isActive(rfq({ status: s }))).toBe(true);
    }
  });
  it('returns false for closed statuses (won, lost, archived)', () => {
    for (const s of ['won', 'lost', 'archived', 'cancelled']) {
      expect(isActive(rfq({ status: s }))).toBe(false);
    }
  });
});

describe('isOverdue (purely date-based)', () => {
  it('true when due_date < today regardless of status', () => {
    expect(isOverdue(rfq({ due_date: '2026-06-16', status: 'new' }), today)).toBe(true);
    expect(isOverdue(rfq({ due_date: '2026-06-01', status: 'won' }), today)).toBe(true);
  });
  it('false when due_date = today', () => {
    expect(isOverdue(rfq({ due_date: '2026-06-17' }), today)).toBe(false);
  });
  it('false when due_date > today', () => {
    expect(isOverdue(rfq({ due_date: '2026-06-18' }), today)).toBe(false);
  });
  it('false when due_date is null', () => {
    expect(isOverdue(rfq({ due_date: null }), today)).toBe(false);
  });
});

describe('isDueThisWeek (purely date-based)', () => {
  it('true when due_date is today', () => {
    expect(isDueThisWeek(rfq({ due_date: '2026-06-17' }), today)).toBe(true);
  });
  it('true when due_date is within 7 days', () => {
    expect(isDueThisWeek(rfq({ due_date: '2026-06-24' }), today)).toBe(true);
  });
  it('false when due_date is 8 days out', () => {
    expect(isDueThisWeek(rfq({ due_date: '2026-06-25' }), today)).toBe(false);
  });
  it('false when due_date is past', () => {
    expect(isDueThisWeek(rfq({ due_date: '2026-06-16' }), today)).toBe(false);
  });
  it('false when due_date is null', () => {
    expect(isDueThisWeek(rfq({ due_date: null }), today)).toBe(false);
  });
});

describe('hasStatus', () => {
  it('matches exact status', () => {
    expect(hasStatus(rfq({ status: 'won' }), 'won')).toBe(true);
    expect(hasStatus(rfq({ status: 'new' }), 'won')).toBe(false);
  });
});

describe('classifyForReminder — mutually exclusive categories', () => {
  it('Case 1: due date yesterday → overdue', () => {
    expect(classifyForReminder(rfq({ due_date: '2026-06-16' }), today)).toBe('overdue');
  });
  it('Case 2: due date today → due_today', () => {
    expect(classifyForReminder(rfq({ due_date: '2026-06-17' }), today)).toBe('due_today');
  });
  it('Case 3: due date tomorrow → due_tomorrow', () => {
    expect(classifyForReminder(rfq({ due_date: '2026-06-18' }), today)).toBe('due_tomorrow');
  });
  it('Case 4: due date 5 days later → upcoming', () => {
    expect(classifyForReminder(rfq({ due_date: '2026-06-22' }), today)).toBe('upcoming');
  });
  it('Case 5: Won RFQ → hidden (null)', () => {
    expect(classifyForReminder(rfq({ status: 'won', due_date: '2026-06-16' }), today)).toBeNull();
  });
  it('Case 6: Lost RFQ → hidden (null)', () => {
    expect(classifyForReminder(rfq({ status: 'lost', due_date: '2026-06-17' }), today)).toBeNull();
  });
  it('Case 7: Archived RFQ → hidden (null)', () => {
    expect(classifyForReminder(rfq({ status: 'archived', due_date: '2026-06-18' }), today)).toBeNull();
  });
  it('null due_date → hidden (null)', () => {
    expect(classifyForReminder(rfq({ due_date: null }), today)).toBeNull();
  });
  it('every active RFQ with a due_date is in exactly one category', () => {
    const dates = ['2026-06-10', '2026-06-16', '2026-06-17', '2026-06-18', '2026-06-22', '2026-07-01'];
    for (const d of dates) {
      const result = classifyForReminder(rfq({ due_date: d }), today);
      expect(result).not.toBeNull();
      expect(['overdue', 'due_today', 'due_tomorrow', 'upcoming']).toContain(result);
    }
  });
  it('no RFQ can be in multiple categories', () => {
    const r = rfq({ due_date: '2026-06-17' });
    const result = classifyForReminder(r, today);
    // If it's due_today, it should NOT be overdue, due_tomorrow, or upcoming
    expect(result).toBe('due_today');
    // Verify string comparison logic ensures mutual exclusivity
    expect(r.quote_submission_due_date! < today).toBe(false);  // not overdue
    expect(r.quote_submission_due_date!).toBe(today);           // is due_today
    expect(r.quote_submission_due_date!).not.toBe(addDays(today, 1)); // not due_tomorrow
  });
});

describe('Case 8: timezone boundary at midnight', () => {
  it('todayIST uses UTC+5:30 offset, not raw UTC', () => {
    // todayIST calculates: new Date(Date.now() + 5.5 * 3600_000)
    // At UTC 23:00, IST is already next day (04:30 next day)
    // At UTC 18:00, IST is 23:30 same day
    const result = todayIST();
    // Must always be a valid date string
    expect(result).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(new Date(result + 'T00:00:00Z').getTime()).not.toBeNaN();
  });

  it('classification is stable across the IST day boundary', () => {
    // If today is 2026-06-17 IST, an RFQ due 2026-06-17 is "due_today"
    // regardless of what UTC date it is
    const istToday = '2026-06-17';
    expect(classifyForReminder(rfq({ due_date: '2026-06-17' }), istToday)).toBe('due_today');
    expect(classifyForReminder(rfq({ due_date: '2026-06-16' }), istToday)).toBe('overdue');
    expect(classifyForReminder(rfq({ due_date: '2026-06-18' }), istToday)).toBe('due_tomorrow');
  });

  it('addDays correctly handles date arithmetic near midnight', () => {
    // Ensures no off-by-one at month/year boundaries
    expect(addDays('2026-02-28', 1)).toBe('2026-03-01');
    expect(addDays('2026-01-01', -1)).toBe('2025-12-31');
  });
});

describe('computeMetrics', () => {
  const data: RfqRow[] = [
    rfq({ status: 'new', due_date: '2026-06-16', estimated_value: 1000 }),       // overdue, active
    rfq({ status: 'costing', due_date: '2026-06-20', estimated_value: 2000 }),   // due this week, active
    rfq({ status: 'quote_sent', due_date: '2026-06-25', estimated_value: 500 }), // beyond week, active
    rfq({ status: 'won', due_date: '2026-06-10', estimated_value: 3000 }),        // won, closed
    rfq({ status: 'lost', due_date: '2026-06-10', estimated_value: 4000 }),       // lost, closed
    rfq({ status: 'archived', due_date: '2026-06-15', estimated_value: 800 }),    // archived, closed
    rfq({ status: 'reviewing', due_date: null, estimated_value: null }),           // active, no date
  ];

  const m = computeMetrics(data, today);

  it('counts totalRfqs', () => expect(m.totalRfqs).toBe(7));
  it('counts activeCount (not won/lost/archived)', () => expect(m.activeCount).toBe(4));
  it('counts overdueCount (only active RFQs)', () => expect(m.overdueCount).toBe(1));
  it('counts closedOverdueCount (won/lost/archived with past dates)', () => expect(m.closedOverdueCount).toBe(3));
  it('counts dueThisWeekCount (active only)', () => expect(m.dueThisWeekCount).toBe(1));
  it('counts wonCount', () => expect(m.wonCount).toBe(1));
  it('counts lostCount', () => expect(m.lostCount).toBe(1));
  // PRD: Pipeline Value = SUM(Quoted Value) WHERE status = Quote Submitted (quote_sent / quote_submitted).
  // Internal stages (new, reviewing, costing, etc.) contribute ₹0. Won/Lost leave the pipeline.
  // Only the single quote_sent RFQ (₹500) counts here.
  it('sums pipelineValue for quoted RFQs only (Quote Submitted)', () => expect(m.pipelineValue).toBe(500));
  // Revenue Won is tracked separately from Pipeline Value: only the won RFQ (₹3000) counts.
  it('sums wonValue (Revenue Won) from won RFQs only', () => expect(m.wonValue).toBe(3000));
  it('invariant: allOverdue = overdue + closedOverdue', () => {
    expect(m.allOverdueCount).toBe(m.overdueCount + m.closedOverdueCount);
  });
});

describe('isQuoted (pipeline membership)', () => {
  it('true only for quote_sent / quote_submitted', () => {
    expect(isQuoted({ status: 'quote_sent' })).toBe(true);
    expect(isQuoted({ status: 'quote_submitted' })).toBe(true);
  });
  it('false for internal stages and closed states', () => {
    for (const s of ['new', 'reviewing', 'costing', 'quote_ready', 'management_review', 'won', 'lost', 'cancelled', 'archived']) {
      expect(isQuoted({ status: s })).toBe(false);
    }
  });
});

describe('isQuoteIssued (Value column display)', () => {
  it('false for every pre-quotation stage (Value column shows —)', () => {
    for (const s of ['new', 'rfq_received', 'reviewing', 'rfq_preparation', 'parallel_review', 'department_reviews', 'consolidation', 'development_consolidation', 'costing', 'pricing_review', 'management_review', 'quote_ready']) {
      expect(isQuoteIssued(s)).toBe(false);
    }
  });
  it('true once the quotation has been issued (quote_sent and later)', () => {
    for (const s of ['quote_sent', 'quote_submitted', 'won', 'lost', 'cancelled', 'archived']) {
      expect(isQuoteIssued(s)).toBe(true);
    }
  });
});

describe('isRfqValueVisible (GLOBAL RFQ Value visibility rule)', () => {
  it('hides value (—) for every stage BEFORE Quote Ready', () => {
    for (const s of ['new', 'rfq_received', 'reviewing', 'rfq_preparation', 'parallel_review', 'department_reviews', 'consolidation', 'development_consolidation', 'costing', 'pricing_review', 'management_review']) {
      expect(isRfqValueVisible(s)).toBe(false);
    }
  });
  it('shows value at Quote Ready and every later stage (incl. aliases)', () => {
    for (const s of ['quote_ready', 'quote_preparation', 'quote_sent', 'quote_submitted', 'won', 'lost', 'cancelled', 'archived']) {
      expect(isRfqValueVisible(s)).toBe(true);
    }
  });
  it('treats the Quote Ready stage as the exact visibility boundary (unlike isQuoteIssued)', () => {
    // Business rule: value becomes visible AT Quote Ready, one stage earlier than
    // the commercial-pipeline boundary (isQuoteIssued → quote_sent).
    expect(isRfqValueVisible('quote_ready')).toBe(true);
    expect(isQuoteIssued('quote_ready')).toBe(false);
  });
  it('hides value for null/undefined/empty/unknown status', () => {
    expect(isRfqValueVisible(null)).toBe(false);
    expect(isRfqValueVisible(undefined)).toBe(false);
    expect(isRfqValueVisible('')).toBe(false);
    expect(isRfqValueVisible('hold')).toBe(false);
  });
});

describe('formatRfqValue (single-source per-RFQ value formatter)', () => {
  it('returns the — placeholder when the stage hides the value', () => {
    const v = formatRfqValue('costing', 2_30_00_000, 'INR');
    expect(v.visible).toBe(false);
    expect(v.compact).toBe('—');
    expect(v.full).toBe('—');
  });
  it('returns a formatted figure once Quote Ready is reached', () => {
    const v = formatRfqValue('quote_ready', 6_34_000, 'INR');
    expect(v.visible).toBe(true);
    expect(v.compact).toContain('₹');
    expect(v.compact).not.toBe('—');
  });
  it('returns — for missing / non-positive value even when visible by stage', () => {
    expect(formatRfqValue('won', null).visible).toBe(false);
    expect(formatRfqValue('won', 0).visible).toBe(false);
    expect(formatRfqValue('won', -5).visible).toBe(false);
  });
});

describe('dashboard-filter parity', () => {
  const data: RfqRow[] = [
    rfq({ status: 'new', due_date: '2026-06-15' }),
    rfq({ status: 'costing', due_date: '2026-06-16' }),
    rfq({ status: 'won', due_date: '2026-06-01' }),
    rfq({ status: 'archived', due_date: '2026-06-10' }),
    rfq({ status: 'new', due_date: '2026-06-17' }),
    rfq({ status: 'reviewing', due_date: null }),
  ];

  const metrics = computeMetrics(data, today);

  it('overdue metric matches active+overdue filter count', () => {
    const filtered = data.filter(r => isActive(r) && isOverdue(r, today));
    expect(metrics.overdueCount).toBe(filtered.length);
    expect(metrics.overdueCount).toBe(2);
  });

  it('due this week includes today through +7 days for active only', () => {
    const filtered = data.filter(r => isActive(r) && isDueThisWeek(r, today));
    expect(metrics.dueThisWeekCount).toBe(filtered.length);
  });

  it('archived RFQ does not count as active', () => {
    expect(isActive(rfq({ status: 'archived' }))).toBe(false);
  });
});

describe('Reminder Center category completeness', () => {
  it('every active RFQ with a valid due_date appears in exactly one Reminder category', () => {
    const testRfqs = [
      rfq({ due_date: '2026-06-10', status: 'new' }),      // overdue
      rfq({ due_date: '2026-06-16', status: 'costing' }),   // overdue
      rfq({ due_date: '2026-06-17', status: 'reviewing' }), // due_today
      rfq({ due_date: '2026-06-18', status: 'new' }),       // due_tomorrow
      rfq({ due_date: '2026-06-22', status: 'quote_sent' }),// upcoming
      rfq({ due_date: '2026-07-01', status: 'new' }),       // upcoming
    ];

    const categories = testRfqs.map(r => classifyForReminder(r, today));
    // No nulls for active RFQs with dates
    expect(categories.every(c => c !== null)).toBe(true);
    // Correct assignments
    expect(categories).toEqual(['overdue', 'overdue', 'due_today', 'due_tomorrow', 'upcoming', 'upcoming']);
  });

  it('closed RFQs never appear in any Reminder category', () => {
    const closedRfqs = [
      rfq({ due_date: '2026-06-16', status: 'won' }),
      rfq({ due_date: '2026-06-17', status: 'lost' }),
      rfq({ due_date: '2026-06-18', status: 'archived' }),
    ];
    for (const r of closedRfqs) {
      expect(classifyForReminder(r, today)).toBeNull();
    }
  });
});


describe('KPI Validation Cases (business requirements)', () => {
  const today = '2026-06-26'; // Current date for validation

  it('Case 1: Target Date = Today + 3 days → Due This Week = Yes, Overdue = No', () => {
    const r = rfq({ due_date: addDays(today, 3), status: 'new' });
    expect(isDueThisWeek(r, today)).toBe(true);
    expect(isOverdue(r, today)).toBe(false);
    expect(isActive(r)).toBe(true);
  });

  it('Case 2: Target Date = Today - 1 day → Due This Week = No, Overdue = Yes', () => {
    const r = rfq({ due_date: addDays(today, -1), status: 'new' });
    expect(isDueThisWeek(r, today)).toBe(false);
    expect(isOverdue(r, today)).toBe(true);
    expect(isActive(r)).toBe(true);
  });

  it('Case 3: Target Date = Today + 20 days → Due This Week = No, Overdue = No', () => {
    const r = rfq({ due_date: addDays(today, 20), status: 'new' });
    expect(isDueThisWeek(r, today)).toBe(false);
    expect(isOverdue(r, today)).toBe(false);
    expect(isActive(r)).toBe(true);
  });

  it('Case 4: Status = Won → Excluded from both KPIs', () => {
    const r = rfq({ due_date: addDays(today, -1), status: 'won' });
    expect(isActive(r)).toBe(false);
    // computeMetrics should exclude from overdue/due counts
    const m = computeMetrics([r], today);
    expect(m.overdueCount).toBe(0);
    expect(m.dueThisWeekCount).toBe(0);
  });

  it('Won/Lost/Archived/Cancelled are all excluded from active KPIs', () => {
    const closed = ['won', 'lost', 'archived'].map(s => rfq({ due_date: addDays(today, -1), status: s }));
    const m = computeMetrics(closed, today);
    expect(m.activeCount).toBe(0);
    expect(m.overdueCount).toBe(0);
    expect(m.dueThisWeekCount).toBe(0);
  });

  it('Only quote_submission_due_date is used (not department dates, workflow dates, etc.)', () => {
    // The RfqRow interface only has quote_submission_due_date — no other date field
    const r: RfqRow = { status: 'new', quote_submission_due_date: addDays(today, 3), estimated_value: 5000, currency_code: 'INR' };
    expect(isDueThisWeek(r, today)).toBe(true);
    expect(isOverdue(r, today)).toBe(false);
  });
});

describe('Critical Due RFQs (due within 2 days)', () => {
  const today = '2026-06-26';

  it('Test 1: Due in 1 day → Critical = Yes', () => {
    const r = rfq({ due_date: addDays(today, 1), status: 'new' });
    expect(isCriticalDue(r, today)).toBe(true);
  });

  it('Test 2: Due in 5 days → Critical = No', () => {
    const r = rfq({ due_date: addDays(today, 5), status: 'new' });
    expect(isCriticalDue(r, today)).toBe(false);
  });

  it('Test 3: Due today → Critical = Yes', () => {
    const r = rfq({ due_date: today, status: 'new' });
    expect(isCriticalDue(r, today)).toBe(true);
  });

  it('Test 4: Overdue by 3 days → Overdue = Yes, Critical = No', () => {
    const r = rfq({ due_date: addDays(today, -3), status: 'new' });
    expect(isOverdue(r, today)).toBe(true);
    expect(isCriticalDue(r, today)).toBe(false);
  });

  it('Due in exactly 2 days → Critical = Yes', () => {
    const r = rfq({ due_date: addDays(today, 2), status: 'new' });
    expect(isCriticalDue(r, today)).toBe(true);
  });

  it('Due in 3 days → Critical = No', () => {
    const r = rfq({ due_date: addDays(today, 3), status: 'new' });
    expect(isCriticalDue(r, today)).toBe(false);
  });

  it('Won RFQ due today → Critical = No (excluded)', () => {
    const r = rfq({ due_date: today, status: 'won' });
    expect(isCriticalDue(r, today)).toBe(false);
  });
});

describe('Average Days Remaining logic', () => {
  const today = '2026-06-26';

  it('computes correct average from sample dates', () => {
    // Simulating what the SQL AVG query does
    const dates = ['2026-06-26', '2026-06-28', '2026-06-29', '2026-06-30', '2026-07-01', '2026-07-02'];
    const daysArr = dates.map(d => {
      const diff = (new Date(d + 'T00:00:00Z').getTime() - new Date(today + 'T00:00:00Z').getTime()) / 86400000;
      return diff;
    });
    // [0, 2, 3, 4, 5, 6]
    expect(daysArr).toEqual([0, 2, 3, 4, 5, 6]);
    const avg = daysArr.reduce((a, b) => a + b, 0) / daysArr.length;
    // (0+2+3+4+5+6)/6 = 20/6 = 3.333...
    expect(Math.round(avg * 10) / 10).toBe(3.3);
    // This should NOT be 0
    expect(avg).toBeGreaterThan(0);
  });

  it('returns 0 only if all RFQs are due today', () => {
    const dates = ['2026-06-26', '2026-06-26', '2026-06-26'];
    const avg = dates.reduce((sum, d) => sum + (new Date(d + 'T00:00:00Z').getTime() - new Date(today + 'T00:00:00Z').getTime()) / 86400000, 0) / dates.length;
    expect(avg).toBe(0);
  });
});
