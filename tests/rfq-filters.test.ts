import { describe, it, expect } from 'vitest';
import { todayIST, addDays, isActive, isOverdue, isDueThisWeek, hasStatus, computeMetrics, type RfqRow } from '../src/lib/rfq-filters';

const today = '2026-06-12';

function rfq(overrides: Partial<RfqRow> = {}): RfqRow {
  return { status: 'new', due_date: null, estimated_value: null, currency_code: 'INR', ...overrides };
}

describe('todayIST', () => {
  it('returns a YYYY-MM-DD string', () => {
    expect(todayIST()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});

describe('addDays', () => {
  it('adds positive days', () => {
    expect(addDays('2026-06-12', 7)).toBe('2026-06-19');
  });
  it('subtracts days', () => {
    expect(addDays('2026-06-12', -1)).toBe('2026-06-11');
  });
  it('handles month rollover', () => {
    expect(addDays('2026-06-30', 1)).toBe('2026-07-01');
  });
});

describe('isActive (status filter)', () => {
  it('returns true for open statuses', () => {
    for (const s of ['new', 'reviewing', 'costing', 'quote_ready', 'quote_sent']) {
      expect(isActive(rfq({ status: s }))).toBe(true);
    }
  });
  it('returns false for closed statuses', () => {
    for (const s of ['won', 'lost', 'expired']) {
      expect(isActive(rfq({ status: s }))).toBe(false);
    }
  });
});

describe('isOverdue (purely date-based)', () => {
  it('true when due_date < today regardless of status', () => {
    expect(isOverdue(rfq({ due_date: '2026-06-11', status: 'new' }), today)).toBe(true);
    expect(isOverdue(rfq({ due_date: '2026-06-01', status: 'won' }), today)).toBe(true);
    expect(isOverdue(rfq({ due_date: '2026-06-01', status: 'lost' }), today)).toBe(true);
    expect(isOverdue(rfq({ due_date: '2026-06-01', status: 'expired' }), today)).toBe(true);
  });
  it('false when due_date = today', () => {
    expect(isOverdue(rfq({ due_date: '2026-06-12' }), today)).toBe(false);
  });
  it('false when due_date > today', () => {
    expect(isOverdue(rfq({ due_date: '2026-06-13' }), today)).toBe(false);
  });
  it('false when due_date is null', () => {
    expect(isOverdue(rfq({ due_date: null }), today)).toBe(false);
  });
});

describe('isDueThisWeek (purely date-based)', () => {
  it('true when due_date is today regardless of status', () => {
    expect(isDueThisWeek(rfq({ due_date: '2026-06-12', status: 'new' }), today)).toBe(true);
    expect(isDueThisWeek(rfq({ due_date: '2026-06-12', status: 'won' }), today)).toBe(true);
  });
  it('true when due_date is within 7 days', () => {
    expect(isDueThisWeek(rfq({ due_date: '2026-06-18' }), today)).toBe(true);
    expect(isDueThisWeek(rfq({ due_date: '2026-06-19' }), today)).toBe(true);
  });
  it('false when due_date is 8 days out', () => {
    expect(isDueThisWeek(rfq({ due_date: '2026-06-20' }), today)).toBe(false);
  });
  it('false when due_date is past (overdue)', () => {
    expect(isDueThisWeek(rfq({ due_date: '2026-06-11' }), today)).toBe(false);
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

describe('status and date filters are independent', () => {
  it('an RFQ can match both a status filter AND an overdue filter', () => {
    const r = rfq({ status: 'new', due_date: '2026-06-10' });
    expect(hasStatus(r, 'new')).toBe(true);
    expect(isOverdue(r, today)).toBe(true);
  });

  it('a won RFQ with past due date appears in both Won and Overdue', () => {
    const r = rfq({ status: 'won', due_date: '2026-06-01' });
    expect(hasStatus(r, 'won')).toBe(true);
    expect(isOverdue(r, today)).toBe(true);
  });

  it('a won RFQ with future due date is in Won but not Overdue', () => {
    const r = rfq({ status: 'won', due_date: '2026-06-15' });
    expect(hasStatus(r, 'won')).toBe(true);
    expect(isOverdue(r, today)).toBe(false);
    expect(isDueThisWeek(r, today)).toBe(true);
  });
});

describe('computeMetrics', () => {
  const data: RfqRow[] = [
    rfq({ status: 'new', due_date: '2026-06-11', estimated_value: 1000 }),       // overdue, active
    rfq({ status: 'costing', due_date: '2026-06-14', estimated_value: 2000 }),   // due this week, active
    rfq({ status: 'quote_sent', due_date: '2026-06-20', estimated_value: 500 }), // beyond week, active
    rfq({ status: 'won', due_date: '2026-06-10', estimated_value: 3000 }),        // won, overdue (date-based)
    rfq({ status: 'lost', due_date: '2026-06-10', estimated_value: 4000 }),       // lost, overdue (date-based)
    rfq({ status: 'reviewing', due_date: null, estimated_value: null }),           // active, no date
  ];

  const m = computeMetrics(data, today);

  it('counts totalRfqs', () => {
    expect(m.totalRfqs).toBe(6);
  });

  it('counts activeCount (not won/lost/expired)', () => {
    expect(m.activeCount).toBe(4);
  });

  it('counts overdueCount (only active RFQs)', () => {
    expect(m.overdueCount).toBe(1); // new(06-11) only; won and lost excluded
  });

  it('counts dueThisWeekCount (purely date-based)', () => {
    expect(m.dueThisWeekCount).toBe(1);
  });

  it('counts wonCount', () => {
    expect(m.wonCount).toBe(1);
  });

  it('counts lostCount', () => {
    expect(m.lostCount).toBe(1);
  });

  it('sums pipelineValue for active only', () => {
    expect(m.pipelineValue).toBe(3500); // 1000 + 2000 + 500
  });
});

describe('dashboard-filter parity', () => {
  const data: RfqRow[] = [
    rfq({ status: 'new', due_date: '2026-06-10' }),
    rfq({ status: 'costing', due_date: '2026-06-11' }),
    rfq({ status: 'won', due_date: '2026-06-01' }),   // overdue (date-based)
    rfq({ status: 'new', due_date: '2026-06-12' }),   // today = due this week, not overdue
    rfq({ status: 'reviewing', due_date: null }),      // no due date
  ];

  const metrics = computeMetrics(data, today);
  const filtered = data.filter(r => isActive(r) && isOverdue(r, today));

  it('overdue metric matches overdue filter count', () => {
    expect(metrics.overdueCount).toBe(filtered.length);
    expect(metrics.overdueCount).toBe(2); // new(06-10) + costing(06-11); won excluded
  });

  it('due this week metric matches filter count', () => {
    const dtwFiltered = data.filter(r => isDueThisWeek(r, today));
    expect(metrics.dueThisWeekCount).toBe(dtwFiltered.length);
  });

  it('active metric matches filter count', () => {
    const activeFiltered = data.filter(r => isActive(r));
    expect(metrics.activeCount).toBe(activeFiltered.length);
  });

  it('won metric matches filter count', () => {
    const wonFiltered = data.filter(r => hasStatus(r, 'won'));
    expect(metrics.wonCount).toBe(wonFiltered.length);
  });

  it('lost metric matches filter count', () => {
    const lostFiltered = data.filter(r => hasStatus(r, 'lost'));
    expect(metrics.lostCount).toBe(lostFiltered.length);
  });
});

describe('detail page daysRemaining agrees with isOverdue', () => {
  function detailPageOverdue(dueDate: string, refToday: string) {
    const diffMs = new Date(dueDate + 'T00:00:00Z').getTime() - new Date(refToday + 'T00:00:00Z').getTime();
    const daysRemaining = Math.round(diffMs / 86400000);
    return { daysRemaining, isOverdue: daysRemaining < 0 };
  }

  it('due_date before today: both agree overdue', () => {
    const r = rfq({ status: 'new', due_date: '2026-06-11' });
    const detail = detailPageOverdue(r.due_date!, today);
    expect(detail.isOverdue).toBe(true);
    expect(isOverdue(r, today)).toBe(true);
  });

  it('due_date equals today: both agree NOT overdue', () => {
    const r = rfq({ status: 'new', due_date: '2026-06-12' });
    const detail = detailPageOverdue(r.due_date!, today);
    expect(detail.isOverdue).toBe(false);
    expect(isOverdue(r, today)).toBe(false);
  });

  it('due_date after today: both agree NOT overdue', () => {
    const r = rfq({ status: 'new', due_date: '2026-06-15' });
    const detail = detailPageOverdue(r.due_date!, today);
    expect(detail.isOverdue).toBe(false);
    expect(isOverdue(r, today)).toBe(false);
  });

  it('closed status with past date: detail page and isOverdue both say overdue', () => {
    const r = rfq({ status: 'won', due_date: '2026-06-01' });
    const detail = detailPageOverdue(r.due_date!, today);
    expect(detail.isOverdue).toBe(true);
    expect(isOverdue(r, today)).toBe(true);
  });

  it('overdue count matches between detail page logic and computeMetrics for active RFQs', () => {
    const data: RfqRow[] = [
      rfq({ status: 'new', due_date: '2026-06-10' }),
      rfq({ status: 'costing', due_date: '2026-06-11' }),
      rfq({ status: 'new', due_date: '2026-06-12' }),
      rfq({ status: 'won', due_date: '2026-06-01' }),
    ];
    const metrics = computeMetrics(data, today);
    const detailOverdueCount = data.filter(r => {
      if (!r.due_date) return false;
      return isActive(r) && detailPageOverdue(r.due_date, today).isOverdue;
    }).length;
    expect(detailOverdueCount).toBe(metrics.overdueCount);
  });
});
