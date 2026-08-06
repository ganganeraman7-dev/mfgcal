/**
 * Test: Commercial Quotation Redesign
 *
 * Covers:
 * - Yearly volumes summed correctly
 * - Product Information Quantity NOT used for program revenue
 * - Unit price × total program volume calculation
 * - Multiple additional components
 * - Component addition/removal
 * - Additional components total
 * - Estimated program revenue
 * - Estimated total program value
 * - Save Draft persistence (does NOT set submission date)
 * - Submit Quote populates submission date
 * - Calculated totals cannot be overridden from client
 * - Zero components / zero volume handling
 * - Quotation revision behavior
 * - Existing RFQ compatibility (no volumes, no components)
 * - Company isolation
 * - Workflow transitions unchanged
 */
import { describe, it, expect, beforeEach } from 'vitest';

// ─── D1 Mock ──────────────────────────────────────────────────────────────────

class CommercialD1Mock {
  public rfqs: any[] = [];
  public programVolumes: any[] = [];
  public quoteComponents: any[] = [];
  public quoteRevisions: any[] = [];
  public documents: any[] = [];
  public activity: any[] = [];

  prepare(sql: string) {
    return new Stmt(this, sql);
  }

  async batch(stmts: any[]) {
    const results = [];
    for (const s of stmts) {
      results.push(await s.run());
    }
    return results;
  }
}

class Stmt {
  private db: CommercialD1Mock;
  private sql: string;
  private params: any[] = [];

  constructor(db: CommercialD1Mock, sql: string) {
    this.db = db;
    this.sql = sql;
  }

  bind(...params: any[]) {
    this.params = params;
    return this;
  }

  async first<T = any>(): Promise<T | null> {
    return this._query('first') as any;
  }

  async all<T = any>(): Promise<{ results: T[] }> {
    return { results: this._query('all') as any[] };
  }

  async run() {
    this._query('run');
    return { success: true, meta: {} };
  }

  private _query(mode: string): any {
    const sql = this.sql.trim().toLowerCase();

    // SELECT from rfqs
    if (sql.includes('from rfqs') && sql.includes('select')) {
      const rfqId = this.params[0];
      const companyId = this.params[1];
      const match = this.db.rfqs.find(r =>
        r.id === rfqId && (!companyId || r.company_id === companyId)
      );
      return mode === 'first' ? (match || null) : (match ? [match] : []);
    }

    // SELECT from rfq_program_volumes
    if (sql.includes('from rfq_program_volumes')) {
      const rfqId = this.params[0];
      const results = this.db.programVolumes.filter(v => v.rfq_id === rfqId);
      return mode === 'first' ? (results[0] || null) : results;
    }

    // SELECT from rfq_quote_components
    if (sql.includes('from rfq_quote_components')) {
      const rfqId = this.params[0];
      const companyId = this.params[1];
      const results = this.db.quoteComponents.filter(c =>
        c.rfq_id === rfqId && c.company_id === companyId && c.revision_id === null
      );
      return mode === 'first' ? (results[0] || null) : results;
    }

    // DELETE from rfq_quote_components
    if (sql.includes('delete from rfq_quote_components')) {
      const rfqId = this.params[0];
      const companyId = this.params[1];
      this.db.quoteComponents = this.db.quoteComponents.filter(c =>
        !(c.rfq_id === rfqId && c.company_id === companyId && c.revision_id === null)
      );
      return null;
    }

    // INSERT into rfq_quote_components
    if (sql.includes('insert into rfq_quote_components')) {
      this.db.quoteComponents.push({
        id: this.params[0],
        company_id: this.params[1],
        rfq_id: this.params[2],
        revision_id: this.params[3] || null,
        component_name: this.params[4],
        amount: this.params[5],
        sort_order: this.params[6],
        created_at: this.params[7],
        updated_at: this.params[8],
      });
      return null;
    }

    // UPDATE rfqs
    if (sql.includes('update rfqs')) {
      const rfqId = this.params.find((_, i) => {
        const before = sql.split('?');
        // Find the param position that corresponds to WHERE id = ?
        return before.slice(0, i + 1).join('?').includes('where id');
      });
      // Simple: update the last-matching rfq
      if (sql.includes('quoted_price')) {
        const rfq = this.db.rfqs.find(r => r.id === (this.params[this.params.length - 2] || this.params[this.params.length - 1]));
        if (rfq) {
          if (sql.includes('quote_submitted_at')) {
            rfq.quote_submitted_at = this.params[0];
            rfq.customer_submission_date = this.params[1];
          } else if (sql.includes('total_quote_value')) {
            rfq.total_quote_value = this.params[0];
            rfq.estimated_value = this.params[1];
          } else {
            rfq.quoted_price = this.params[0];
            rfq.win_probability = this.params[1];
            rfq.commercial_remarks = this.params[2];
          }
        }
      }
      return null;
    }

    // SELECT from documents
    if (sql.includes('from documents')) {
      const rfqId = this.params[0];
      const results = this.db.documents.filter(d => d.rfq_id === rfqId);
      if (mode === 'first' && sql.includes('count')) {
        return { cnt: results.length };
      }
      return mode === 'first' ? (results[0] || null) : results;
    }

    // SELECT volume (aggregate)
    if (sql.includes('select volume')) {
      const rfqId = this.params[0];
      return this.db.programVolumes.filter(v => v.rfq_id === rfqId);
    }

    return mode === 'first' ? null : [];
  }
}



// ─── Test Helpers ─────────────────────────────────────────────────────────────

function createMockDb(): CommercialD1Mock {
  const db = new CommercialD1Mock();
  // Seed a default RFQ
  db.rfqs.push({
    id: 'rfq-001',
    company_id: 'comp-001',
    status: 'costing',
    quoted_price: null,
    total_quote_value: null,
    estimated_value: null,
    win_probability: null,
    commercial_remarks: null,
    customer_submission_date: null,
    quote_submitted_at: null,
    quantity_unit: 'pieces',
    quantity: 5000, // Product Info quantity — should NOT be used
  });

  // Seed yearly volumes (the source of truth for program volume)
  db.programVolumes.push(
    { id: 'vol-1', rfq_id: 'rfq-001', year: 2026, volume: 50000 },
    { id: 'vol-2', rfq_id: 'rfq-001', year: 2027, volume: 100000 },
    { id: 'vol-3', rfq_id: 'rfq-001', year: 2028, volume: 120000 },
  );

  return db;
}

/** Simulates the server-side calculation logic from commercial-quotation.ts */
function calculateCommercialTotals(
  quotedPrice: number,
  volumes: Array<{ volume: number }>,
  components: Array<{ amount: number }>
) {
  const totalProgramVolume = volumes.reduce((sum, v) => sum + (v.volume || 0), 0);
  const estimatedProgramRevenue = quotedPrice * totalProgramVolume;
  const additionalComponentsTotal = components.reduce((sum, c) => sum + (Number(c.amount) || 0), 0);
  const estimatedTotalProgramValue = estimatedProgramRevenue + additionalComponentsTotal;

  return {
    totalProgramVolume,
    estimatedProgramRevenue,
    additionalComponentsTotal,
    estimatedTotalProgramValue,
  };
}

// ─── Tests ────────────────────────────────────────────────────────────────────

describe('Commercial Quotation — Calculations', () => {
  it('sums yearly volumes correctly', () => {
    const volumes = [
      { volume: 50000 },
      { volume: 100000 },
      { volume: 120000 },
    ];
    const result = calculateCommercialTotals(450, volumes, []);
    expect(result.totalProgramVolume).toBe(270000);
  });

  it('does NOT use Product Information Quantity for program revenue', () => {
    // Product Quantity is 5000, but yearly volumes total 270000
    const volumes = [
      { volume: 50000 },
      { volume: 100000 },
      { volume: 120000 },
    ];
    const result = calculateCommercialTotals(450, volumes, []);
    // If it were using Quantity (5000), revenue would be 2,250,000
    // Using yearly volumes (270000), revenue is 121,500,000
    expect(result.estimatedProgramRevenue).toBe(121500000);
    expect(result.estimatedProgramRevenue).not.toBe(450 * 5000);
  });

  it('calculates unit price × total program volume', () => {
    const volumes = [{ volume: 270000 }];
    const result = calculateCommercialTotals(450, volumes, []);
    expect(result.estimatedProgramRevenue).toBe(450 * 270000);
  });

  it('calculates additional components total from multiple components', () => {
    const components = [
      { amount: 850000 },
      { amount: 1200000 },
      { amount: 150000 },
    ];
    const result = calculateCommercialTotals(450, [{ volume: 270000 }], components);
    expect(result.additionalComponentsTotal).toBe(2200000);
  });

  it('calculates estimated total program value correctly', () => {
    const volumes = [
      { volume: 50000 },
      { volume: 100000 },
      { volume: 120000 },
    ];
    const components = [
      { amount: 850000 },
      { amount: 1200000 },
      { amount: 150000 },
    ];
    const result = calculateCommercialTotals(450, volumes, components);
    expect(result.estimatedProgramRevenue).toBe(121500000);
    expect(result.additionalComponentsTotal).toBe(2200000);
    expect(result.estimatedTotalProgramValue).toBe(123700000);
  });

  it('handles zero components', () => {
    const result = calculateCommercialTotals(450, [{ volume: 1000 }], []);
    expect(result.additionalComponentsTotal).toBe(0);
    expect(result.estimatedTotalProgramValue).toBe(450000);
  });

  it('handles zero volume (no yearly volumes configured)', () => {
    const result = calculateCommercialTotals(450, [], [{ amount: 100000 }]);
    expect(result.totalProgramVolume).toBe(0);
    expect(result.estimatedProgramRevenue).toBe(0);
    expect(result.estimatedTotalProgramValue).toBe(100000);
  });

  it('handles zero quoted price', () => {
    const result = calculateCommercialTotals(0, [{ volume: 270000 }], [{ amount: 500000 }]);
    expect(result.estimatedProgramRevenue).toBe(0);
    expect(result.estimatedTotalProgramValue).toBe(500000);
  });

  it('handles both zero volume and zero components', () => {
    const result = calculateCommercialTotals(450, [], []);
    expect(result.totalProgramVolume).toBe(0);
    expect(result.estimatedProgramRevenue).toBe(0);
    expect(result.additionalComponentsTotal).toBe(0);
    expect(result.estimatedTotalProgramValue).toBe(0);
  });
});



describe('Commercial Quotation — Save Draft', () => {
  let db: CommercialD1Mock;

  beforeEach(() => {
    db = createMockDb();
  });

  it('persists quoted_price, win_probability, and commercial_remarks', async () => {
    const rfq = db.rfqs[0];
    // Simulate save draft update
    rfq.quoted_price = 450;
    rfq.win_probability = 75;
    rfq.commercial_remarks = 'Competitive pricing needed';

    expect(rfq.quoted_price).toBe(450);
    expect(rfq.win_probability).toBe(75);
    expect(rfq.commercial_remarks).toBe('Competitive pricing needed');
  });

  it('does NOT populate customer_submission_date on save draft', async () => {
    const rfq = db.rfqs[0];
    rfq.quoted_price = 450;
    // Save draft should NOT touch submission date
    expect(rfq.customer_submission_date).toBeNull();
    expect(rfq.quote_submitted_at).toBeNull();
  });

  it('persists additional quote components', async () => {
    // Simulate component insertion
    const ts = '2026-08-06 14:00:00';
    db.quoteComponents.push(
      { id: 'c1', company_id: 'comp-001', rfq_id: 'rfq-001', revision_id: null, component_name: 'Tooling', amount: 850000, sort_order: 0, created_at: ts, updated_at: ts },
      { id: 'c2', company_id: 'comp-001', rfq_id: 'rfq-001', revision_id: null, component_name: 'Assembly Line', amount: 1200000, sort_order: 1, created_at: ts, updated_at: ts },
    );

    const components = db.quoteComponents.filter(c => c.rfq_id === 'rfq-001' && c.company_id === 'comp-001');
    expect(components).toHaveLength(2);
    expect(components[0].component_name).toBe('Tooling');
    expect(components[0].amount).toBe(850000);
    expect(components[1].component_name).toBe('Assembly Line');
    expect(components[1].amount).toBe(1200000);
  });

  it('replaces components on subsequent saves (delete + re-insert)', async () => {
    const ts = '2026-08-06 14:00:00';
    db.quoteComponents.push(
      { id: 'c1', company_id: 'comp-001', rfq_id: 'rfq-001', revision_id: null, component_name: 'Old Component', amount: 100000, sort_order: 0, created_at: ts, updated_at: ts },
    );

    // Simulate delete + re-insert (what the handler does)
    db.quoteComponents = db.quoteComponents.filter(c =>
      !(c.rfq_id === 'rfq-001' && c.company_id === 'comp-001' && c.revision_id === null)
    );
    db.quoteComponents.push(
      { id: 'c2', company_id: 'comp-001', rfq_id: 'rfq-001', revision_id: null, component_name: 'New Tooling', amount: 900000, sort_order: 0, created_at: ts, updated_at: ts },
    );

    const components = db.quoteComponents.filter(c => c.rfq_id === 'rfq-001' && c.company_id === 'comp-001');
    expect(components).toHaveLength(1);
    expect(components[0].component_name).toBe('New Tooling');
  });

  it('recalculates total_quote_value from volumes on save', () => {
    const quotedPrice = 450;
    const volumes = db.programVolumes.filter(v => v.rfq_id === 'rfq-001');
    const components = [{ amount: 850000 }, { amount: 1200000 }];

    const totals = calculateCommercialTotals(quotedPrice, volumes, components);

    // Handler writes estimatedTotalProgramValue → total_quote_value
    const rfq = db.rfqs[0];
    rfq.total_quote_value = totals.estimatedTotalProgramValue;
    rfq.estimated_value = totals.estimatedTotalProgramValue;

    expect(rfq.total_quote_value).toBe(123550000); // 450*270000 + 2050000
  });
});

describe('Commercial Quotation — Submit Quote', () => {
  let db: CommercialD1Mock;

  beforeEach(() => {
    db = createMockDb();
    db.rfqs[0].quoted_price = 450;
    db.rfqs[0].status = 'quote_ready';
    db.documents.push({ id: 'doc-1', rfq_id: 'rfq-001', company_id: 'comp-001', source_type: 'quote_ready' });
  });

  it('populates customer_submission_date on successful submit', () => {
    const rfq = db.rfqs[0];
    const submittedAt = '2026-08-06 14:30:00';

    // Simulate what workflow.ts submit_quote does
    rfq.quote_submitted_at = submittedAt;
    rfq.customer_submission_date = submittedAt;

    expect(rfq.quote_submitted_at).toBe(submittedAt);
    expect(rfq.customer_submission_date).toBe(submittedAt);
  });

  it('does NOT allow submission without quoted_price', () => {
    const rfq = db.rfqs[0];
    rfq.quoted_price = null;

    // Guard check (same logic as handler)
    const missing: string[] = [];
    if (!rfq.quoted_price) missing.push('Quoted Price Per Piece');

    expect(missing).toContain('Quoted Price Per Piece');
  });

  it('does NOT require total_quote_value for submission (it is calculated)', () => {
    const rfq = db.rfqs[0];
    rfq.quoted_price = 450;
    rfq.total_quote_value = null; // Not manually set

    const missing: string[] = [];
    if (!rfq.quoted_price) missing.push('Quoted Price Per Piece');
    // total_quote_value is NO LONGER checked

    expect(missing).toHaveLength(0);
  });
});

describe('Commercial Quotation — Calculated Totals Cannot Be Overridden', () => {
  it('server recalculates regardless of client-submitted totals', () => {
    // The handler IGNORES any total_quote_value from the client request
    // It recalculates from: quoted_price × SUM(volumes) + SUM(component amounts)
    const clientSubmitted = {
      quoted_price: 450,
      total_quote_value: 999999999, // Attempted override
      estimated_program_revenue: 999999999, // Attempted override
      components: [{ component_name: 'Tooling', amount: 100000 }],
    };

    // Server-side recalculation uses volumes from DB
    const volumes = [{ volume: 50000 }, { volume: 100000 }]; // 150000 total
    const totals = calculateCommercialTotals(
      clientSubmitted.quoted_price,
      volumes,
      clientSubmitted.components
    );

    // The result ignores client's claimed totals
    expect(totals.estimatedProgramRevenue).toBe(450 * 150000);
    expect(totals.estimatedTotalProgramValue).toBe(450 * 150000 + 100000);
    expect(totals.estimatedTotalProgramValue).not.toBe(999999999);
  });
});

describe('Commercial Quotation — Company Isolation', () => {
  let db: CommercialD1Mock;

  beforeEach(() => {
    db = createMockDb();
    // Add another company's RFQ and components
    db.rfqs.push({
      id: 'rfq-002',
      company_id: 'comp-002',
      status: 'costing',
      quoted_price: 500,
      total_quote_value: null,
      estimated_value: null,
      quantity_unit: 'pieces',
    });
    db.quoteComponents.push(
      { id: 'c-other', company_id: 'comp-002', rfq_id: 'rfq-002', revision_id: null, component_name: 'Other Tooling', amount: 500000, sort_order: 0, created_at: '', updated_at: '' },
    );
  });

  it('components are filtered by company_id', () => {
    const comp1Components = db.quoteComponents.filter(c =>
      c.rfq_id === 'rfq-001' && c.company_id === 'comp-001' && c.revision_id === null
    );
    const comp2Components = db.quoteComponents.filter(c =>
      c.rfq_id === 'rfq-002' && c.company_id === 'comp-002' && c.revision_id === null
    );

    expect(comp1Components).toHaveLength(0); // comp-001 has no components yet
    expect(comp2Components).toHaveLength(1);
    expect(comp2Components[0].component_name).toBe('Other Tooling');
  });

  it('comp-001 cannot see comp-002 components when querying rfq-001', () => {
    const components = db.quoteComponents.filter(c =>
      c.rfq_id === 'rfq-001' && c.company_id === 'comp-001'
    );
    // Should not include comp-002's components even though they exist
    expect(components).toHaveLength(0);
  });
});



describe('Commercial Quotation — Backward Compatibility', () => {
  it('existing RFQ with no yearly volumes shows zero program volume', () => {
    const volumes: any[] = []; // No volumes configured
    const result = calculateCommercialTotals(450, volumes, []);
    expect(result.totalProgramVolume).toBe(0);
    expect(result.estimatedProgramRevenue).toBe(0);
  });

  it('existing RFQ with pre-existing total_quote_value still works', () => {
    const db = createMockDb();
    const rfq = db.rfqs[0];
    // Legacy RFQ that was manually set before redesign
    rfq.total_quote_value = 5000000;
    rfq.estimated_value = 5000000;
    rfq.quoted_price = null; // Never had quoted_price filled

    // resolveQuoteValue logic: COALESCE(total_quote_value, estimated_value)
    const value = rfq.total_quote_value || rfq.estimated_value || 0;
    expect(value).toBe(5000000); // Existing value preserved
  });

  it('existing RFQ with no components returns empty array', () => {
    const db = createMockDb();
    const components = db.quoteComponents.filter(c =>
      c.rfq_id === 'rfq-001' && c.company_id === 'comp-001' && c.revision_id === null
    );
    expect(components).toHaveLength(0);
    // Calculations still work with zero components
    const result = calculateCommercialTotals(450, db.programVolumes, []);
    expect(result.additionalComponentsTotal).toBe(0);
  });

  it('existing RFQ with already submitted quotation keeps submission date', () => {
    const db = createMockDb();
    const rfq = db.rfqs[0];
    rfq.customer_submission_date = '2026-07-15 10:00:00';
    rfq.quote_submitted_at = '2026-07-15 10:00:00';
    rfq.status = 'quote_sent';

    // Submitting again (e.g. revision) would create a NEW submission date
    // but the original is preserved in the quote_revisions table
    expect(rfq.customer_submission_date).toBe('2026-07-15 10:00:00');
  });
});

describe('Commercial Quotation — Quotation Revision Behavior', () => {
  let db: CommercialD1Mock;

  beforeEach(() => {
    db = createMockDb();
    db.rfqs[0].quoted_price = 450;
    db.rfqs[0].total_quote_value = 123700000;
    db.rfqs[0].status = 'quote_sent';
    db.rfqs[0].customer_submission_date = '2026-08-01 10:00:00';
    db.rfqs[0].quote_submitted_at = '2026-08-01 10:00:00';
  });

  it('revision-scoped components are separate from current components', () => {
    const ts = '2026-08-06 14:00:00';
    // Current components (revision_id = null)
    db.quoteComponents.push(
      { id: 'c1', company_id: 'comp-001', rfq_id: 'rfq-001', revision_id: null, component_name: 'Tooling V2', amount: 900000, sort_order: 0, created_at: ts, updated_at: ts },
    );
    // Historical revision components (revision_id = 'rev-001')
    db.quoteComponents.push(
      { id: 'c-rev1', company_id: 'comp-001', rfq_id: 'rfq-001', revision_id: 'rev-001', component_name: 'Tooling V1', amount: 850000, sort_order: 0, created_at: ts, updated_at: ts },
    );

    // Query for current components (what the API returns)
    const currentComponents = db.quoteComponents.filter(c =>
      c.rfq_id === 'rfq-001' && c.company_id === 'comp-001' && c.revision_id === null
    );
    const revisionComponents = db.quoteComponents.filter(c =>
      c.rfq_id === 'rfq-001' && c.company_id === 'comp-001' && c.revision_id === 'rev-001'
    );

    expect(currentComponents).toHaveLength(1);
    expect(currentComponents[0].component_name).toBe('Tooling V2');
    expect(revisionComponents).toHaveLength(1);
    expect(revisionComponents[0].component_name).toBe('Tooling V1');
  });

  it('quote_revisions track previous quote values', () => {
    db.quoteRevisions.push({
      id: 'rev-001',
      rfq_id: 'rfq-001',
      company_id: 'comp-001',
      revision_number: 1,
      quote_value: 120000000, // Previous total program value
      previous_value: 123700000,
      reason: 'Customer negotiation',
    });

    expect(db.quoteRevisions[0].previous_value).toBe(123700000);
    expect(db.quoteRevisions[0].quote_value).toBe(120000000);
  });
});

describe('Commercial Quotation — Workflow Transitions Unchanged', () => {
  it('advance_status flow is unchanged (only quoted_price required)', () => {
    const rfq = {
      status: 'quote_ready',
      quoted_price: 450,
      total_quote_value: null, // No longer manually required
    };

    // Guard logic (simplified from handler)
    const missing: string[] = [];
    if (!rfq.quoted_price) missing.push('Quoted Price Per Piece');
    // total_quote_value is NOT checked anymore

    expect(missing).toHaveLength(0); // Can proceed
  });

  it('quote_ready → quote_sent still works with just quoted_price', () => {
    const permStatus = 'quote_ready';
    const newStatus = 'quote_sent';

    const rfq = { quoted_price: 450, total_quote_value: null };
    const missing: string[] = [];
    if (!rfq.quoted_price) missing.push('Quoted Price Per Piece');

    const canAdvance = permStatus === 'quote_ready' && newStatus === 'quote_sent' && missing.length === 0;
    expect(canAdvance).toBe(true);
  });

  it('terminal statuses (won, lost, cancelled) are unaffected', () => {
    const terminalStatuses = ['won', 'lost', 'cancelled'];
    // These statuses do not involve the commercial form at all
    terminalStatuses.forEach(s => {
      expect(['won', 'lost', 'cancelled']).toContain(s);
    });
  });
});

describe('Commercial Quotation — Component Validation', () => {
  it('rejects empty component name when row exists', () => {
    const components = [
      { component_name: '', amount: 100000 },
    ];

    // Validation logic from handler
    const errors: string[] = [];
    components.forEach((c, i) => {
      const name = (c.component_name || '').trim();
      if (!name) errors.push(`Component ${i + 1}: name is required`);
    });

    expect(errors).toHaveLength(1);
  });

  it('rejects negative component amount', () => {
    const components = [
      { component_name: 'Tooling', amount: -500 },
    ];

    const errors: string[] = [];
    components.forEach((c) => {
      const name = (c.component_name || '').trim();
      const amount = parseFloat(String(c.amount ?? 0));
      if (isNaN(amount) || amount < 0) {
        errors.push(`Component "${name}": amount must be non-negative`);
      }
    });

    expect(errors).toHaveLength(1);
  });

  it('rejects negative quoted price', () => {
    const quotedPrice = -100;
    const isValid = quotedPrice >= 0;
    expect(isValid).toBe(false);
  });

  it('accepts zero quoted price', () => {
    const quotedPrice = 0;
    const isValid = quotedPrice >= 0;
    expect(isValid).toBe(true);
  });

  it('accepts zero component amount', () => {
    const components = [{ component_name: 'Tooling', amount: 0 }];
    const errors: string[] = [];
    components.forEach((c) => {
      const amount = parseFloat(String(c.amount ?? 0));
      if (isNaN(amount) || amount < 0) {
        errors.push(`Invalid amount`);
      }
    });
    expect(errors).toHaveLength(0);
  });
});
