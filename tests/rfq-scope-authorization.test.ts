/**
 * RFQ Scope Authorization Regression Tests
 *
 * Tests the canonical getAuthorizedRfqScope() function and verifies:
 * 1. All user types get correct scope (view_all vs view_assigned)
 * 2. Zero authorized RFQs produces 0, not an error
 * 3. Malformed/empty filters don't crash
 * 4. Cross-company isolation is enforced
 * 5. KPI counts match listing counts (consistency)
 * 6. Dynamic departments use the correct scope
 * 7. Query parameters cannot expand authorization scope
 *
 * ROOT CAUSE OF 500:
 *   The old rfqs/index.astro used regex-based query rewriting:
 *     filteredBase.replace(/SELECT [^]+? FROM rfqs/, "SELECT COUNT(*) ...")
 *   This regex failed when the query contained subqueries (authorization scope
 *   for view_assigned users), producing malformed SQL that caused D1 to throw.
 *   The fix replaces all regex rewriting with structural query composition.
 */

import { describe, it, expect } from 'vitest';
import {
  getAuthorizedRfqScope,
  buildScopedCountQuery,
  buildScopedSumQuery,
  buildScopedSelectQuery,
  buildScopedAvgQuery,
  type RfqScopeUser,
} from '../src/lib/rfq-scope';

// ═══════════════════════════════════════════════════════════════════════════════
// TEST USER FIXTURES
// ═══════════════════════════════════════════════════════════════════════════════

const COMPANY_A = 'company-a-uuid';
const COMPANY_B = 'company-b-uuid';

const users: Record<string, RfqScopeUser> = {
  admin: { id: 'user-admin', company_id: COMPANY_A, access_type: 'admin' },
  management: { id: 'user-mgmt', company_id: COMPANY_A, access_type: 'management' },
  business_development: { id: 'user-bd', company_id: COMPANY_A, access_type: 'business_development' },
  product_development: { id: 'user-pd', company_id: COMPANY_A, access_type: 'product_development' },
  customer_pricing: { id: 'user-cp', company_id: COMPANY_A, access_type: 'customer_pricing' },
  manufacturing_engineering: { id: 'user-mfg', company_id: COMPANY_A, access_type: 'manufacturing_engineering' },
  tool_engineering: { id: 'user-tool', company_id: COMPANY_A, access_type: 'tool_engineering' },
  material: { id: 'user-mat', company_id: COMPANY_A, access_type: 'material' },
  sourcing: { id: 'user-src', company_id: COMPANY_A, access_type: 'sourcing' },
  read_only: { id: 'user-ro', company_id: COMPANY_A, access_type: 'read_only' },
  // Dynamic department (not in the hardcoded list)
  quality: { id: 'user-quality', company_id: COMPANY_A, access_type: 'quality' },
  compound_development: { id: 'user-compound', company_id: COMPANY_A, access_type: 'compound_development' },
  // Cross-company user
  other_company_admin: { id: 'user-other', company_id: COMPANY_B, access_type: 'admin' },
  // Legacy role-based user
  legacy_engineering: { id: 'user-legacy-eng', company_id: COMPANY_A, role: 'engineering', department: 'manufacturing' },
};

// ═══════════════════════════════════════════════════════════════════════════════
// SCOPE DETERMINATION TESTS
// ═══════════════════════════════════════════════════════════════════════════════

describe('getAuthorizedRfqScope — Access Type Determination', () => {
  describe('Full Access (view_all) users', () => {
    const fullAccessTypes = ['admin', 'management', 'business_development', 'product_development', 'customer_pricing'];

    for (const accessType of fullAccessTypes) {
      it(`${accessType} has full RFQ access`, () => {
        const scope = getAuthorizedRfqScope(users[accessType]);
        expect(scope.hasFullAccess).toBe(true);
        expect(scope.whereClause).toBe('r.company_id = ?');
        expect(scope.params).toEqual([COMPANY_A]);
      });
    }
  });

  describe('Restricted Access (view_assigned) users', () => {
    const restrictedTypes = ['manufacturing_engineering', 'tool_engineering', 'material', 'sourcing', 'read_only'];

    for (const accessType of restrictedTypes) {
      it(`${accessType} has restricted RFQ access`, () => {
        const scope = getAuthorizedRfqScope(users[accessType]);
        expect(scope.hasFullAccess).toBe(false);
        // Must contain company_id check
        expect(scope.whereClause).toContain('r.company_id = ?');
        // Must contain user_id ownership check
        expect(scope.whereClause).toContain('r.user_id = ?');
        // Must contain department task check
        expect(scope.whereClause).toContain('rfq_department_tasks');
        expect(scope.whereClause).toContain('assigned_to = ?');
        // Must contain parallel review check
        expect(scope.whereClause).toContain('rfq_parallel_reviews');
        expect(scope.whereClause).toContain('assigned_user_id = ?');
        // Params: company_id, user_id, user_id (dept tasks), company_id, user_id (parallel reviews), company_id
        expect(scope.params.length).toBe(6);
        expect(scope.params[0]).toBe(COMPANY_A);
      });
    }
  });

  describe('Dynamic departments (not in hardcoded list)', () => {
    it('quality (dynamic) has restricted RFQ access', () => {
      const scope = getAuthorizedRfqScope(users.quality);
      expect(scope.hasFullAccess).toBe(false);
      expect(scope.whereClause).toContain('rfq_department_tasks');
    });

    it('compound_development (dynamic) has restricted RFQ access', () => {
      const scope = getAuthorizedRfqScope(users.compound_development);
      expect(scope.hasFullAccess).toBe(false);
      expect(scope.whereClause).toContain('rfq_department_tasks');
    });
  });

  describe('Legacy role-based users', () => {
    it('legacy engineering/manufacturing resolves to manufacturing_engineering (restricted)', () => {
      const scope = getAuthorizedRfqScope(users.legacy_engineering);
      expect(scope.hasFullAccess).toBe(false);
    });
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// CROSS-COMPANY ISOLATION
// ═══════════════════════════════════════════════════════════════════════════════

describe('Cross-Company Isolation', () => {
  it('different companies get different scope params', () => {
    const scopeA = getAuthorizedRfqScope(users.admin);
    const scopeB = getAuthorizedRfqScope(users.other_company_admin);
    expect(scopeA.params[0]).toBe(COMPANY_A);
    expect(scopeB.params[0]).toBe(COMPANY_B);
    expect(scopeA.params[0]).not.toBe(scopeB.params[0]);
  });

  it('company_id is ALWAYS in the scope regardless of access type', () => {
    for (const [name, user] of Object.entries(users)) {
      const scope = getAuthorizedRfqScope(user);
      expect(scope.whereClause, `${name} must include company_id`).toContain('r.company_id = ?');
      expect(scope.params[0], `${name} first param must be their company_id`).toBe(user.company_id);
    }
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// QUERY BUILDER TESTS
// ═══════════════════════════════════════════════════════════════════════════════

describe('Query Builders — Structural (no regex)', () => {
  describe('buildScopedCountQuery', () => {
    it('produces valid SQL for full access user', () => {
      const { sql, params } = buildScopedCountQuery(users.admin);
      expect(sql).toBe('SELECT COUNT(*) as c FROM rfqs r WHERE r.company_id = ?');
      expect(params).toEqual([COMPANY_A]);
    });

    it('produces valid SQL for restricted user', () => {
      const { sql, params } = buildScopedCountQuery(users.material);
      expect(sql).toContain('SELECT COUNT(*) as c FROM rfqs r WHERE');
      expect(sql).toContain('rfq_department_tasks');
      expect(params.length).toBe(6);
    });

    it('appends additional WHERE conditions without breaking', () => {
      const { sql, params } = buildScopedCountQuery(
        users.material,
        "AND r.status IN (?,?,?)",
        ['reviewing', 'parallel_review', 'consolidation']
      );
      expect(sql).toContain("AND r.status IN (?,?,?)");
      expect(params.length).toBe(9); // 6 scope + 3 filter
    });

    it('handles empty additional WHERE', () => {
      const { sql, params } = buildScopedCountQuery(users.admin, '', []);
      expect(sql).toBe('SELECT COUNT(*) as c FROM rfqs r WHERE r.company_id = ?');
      expect(params).toEqual([COMPANY_A]);
    });
  });

  describe('buildScopedSumQuery', () => {
    it('produces valid SUM SQL', () => {
      const { sql, params } = buildScopedSumQuery(
        users.admin,
        'COALESCE(r.total_quote_value, r.estimated_value)'
      );
      expect(sql).toContain('SUM(COALESCE(r.total_quote_value, r.estimated_value))');
      expect(sql).toContain('WHERE r.company_id = ?');
      expect(params).toEqual([COMPANY_A]);
    });

    it('includes COALESCE(SUM(...), 0) to prevent NULL results', () => {
      const { sql } = buildScopedSumQuery(users.admin, 'r.estimated_value');
      expect(sql).toContain('COALESCE(SUM(');
    });
  });

  describe('buildScopedSelectQuery', () => {
    it('produces valid SELECT with JOIN', () => {
      const { sql, params } = buildScopedSelectQuery(
        users.admin,
        'r.id, r.rfq_number, c.company_name',
        'LEFT JOIN customers c ON r.customer_id = c.id',
        'AND r.status = ?',
        ['reviewing'],
        'r.created_at DESC',
        10,
        0
      );
      expect(sql).toContain('SELECT r.id, r.rfq_number, c.company_name FROM rfqs r');
      expect(sql).toContain('LEFT JOIN customers c ON r.customer_id = c.id');
      expect(sql).toContain('WHERE r.company_id = ?');
      expect(sql).toContain('AND r.status = ?');
      expect(sql).toContain('ORDER BY r.created_at DESC');
      expect(sql).toContain('LIMIT ?');
      expect(sql).toContain('OFFSET ?');
      expect(params).toEqual([COMPANY_A, 'reviewing', 10, 0]);
    });
  });

  describe('buildScopedAvgQuery', () => {
    it('produces valid AVG SQL', () => {
      const { sql } = buildScopedAvgQuery(users.admin, "julianday('now') - julianday(r.created_at)");
      expect(sql).toContain('AVG(');
      expect(sql).toContain('WHERE r.company_id = ?');
    });
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// FILTER SAFETY — CANNOT EXPAND SCOPE
// ═══════════════════════════════════════════════════════════════════════════════

describe('Filter Parameters Cannot Expand Authorization Scope', () => {
  it('status_in filter narrows (never expands) scope for restricted user', () => {
    const scope = getAuthorizedRfqScope(users.sourcing);
    // Even if user passes status_in=reviewing,consolidation,won,lost
    // The scope's WHERE clause ALWAYS restricts to their assignments
    expect(scope.whereClause).toContain('rfq_department_tasks');
    // The status_in would be appended as: AND r.status IN (...)
    // It's ANDed with the scope, so it can only narrow, never expand
    const { sql } = buildScopedCountQuery(
      users.sourcing,
      "AND r.status IN (?,?,?,?)",
      ['reviewing', 'consolidation', 'won', 'lost']
    );
    // The auth scope's subquery filters are ALWAYS present
    expect(sql).toContain('rfq_department_tasks');
    expect(sql).toContain('rfq_parallel_reviews');
    // The status_in is an additional filter that further restricts
    expect(sql).toContain("AND r.status IN (?,?,?,?)");
  });

  it('malformed status_in with SQL injection attempt is safely parameterized', () => {
    // The status values go through parameterized queries, not string interpolation
    const { sql, params } = buildScopedCountQuery(
      users.sourcing,
      "AND r.status IN (?)",
      ["'; DROP TABLE rfqs; --"]
    );
    // Value is safely parameterized
    expect(params).toContain("'; DROP TABLE rfqs; --");
    // It's not injected into the SQL itself
    expect(sql).not.toContain('DROP TABLE');
  });

  it('empty status_in produces no additional filter (safe fallback)', () => {
    const { sql, params } = buildScopedCountQuery(users.sourcing, '', []);
    // Just the base scope without any additional status filter
    expect(sql).toContain('rfq_department_tasks');
    expect(params.length).toBe(6); // just scope params
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// ZERO RFQS — MUST NOT ERROR
// ═══════════════════════════════════════════════════════════════════════════════

describe('Zero Authorized RFQs Scenario', () => {
  it('scope produces valid SQL even for a user with no assignments', () => {
    const newUser: RfqScopeUser = {
      id: 'user-new-no-assignments',
      company_id: COMPANY_A,
      access_type: 'material',
    };
    const scope = getAuthorizedRfqScope(newUser);
    // Should produce valid SQL (would return 0 rows, not an error)
    expect(scope.whereClause).toBeTruthy();
    expect(scope.params.length).toBeGreaterThan(0);

    // The count query would return { c: 0 }, not throw
    const { sql } = buildScopedCountQuery(newUser);
    expect(sql).toMatch(/^SELECT COUNT\(\*\) as c FROM rfqs r WHERE/);
  });

  it('full-access user in empty company gets valid SQL', () => {
    const newCompanyAdmin: RfqScopeUser = {
      id: 'user-empty-admin',
      company_id: 'company-empty',
      access_type: 'admin',
    };
    const scope = getAuthorizedRfqScope(newCompanyAdmin);
    expect(scope.hasFullAccess).toBe(true);
    const { sql } = buildScopedCountQuery(newCompanyAdmin);
    expect(sql).toBe('SELECT COUNT(*) as c FROM rfqs r WHERE r.company_id = ?');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// KPI/LIST CONSISTENCY
// ═══════════════════════════════════════════════════════════════════════════════

describe('KPI/List Consistency — Same Scope for Both', () => {
  it('count query and select query use identical WHERE clause', () => {
    for (const [name, user] of Object.entries(users)) {
      const scope = getAuthorizedRfqScope(user);
      const countQ = buildScopedCountQuery(user, "AND r.status = ?", ['reviewing']);
      const selectQ = buildScopedSelectQuery(
        user, 'r.id', 'LEFT JOIN customers c ON r.customer_id = c.id',
        'AND r.status = ?', ['reviewing']
      );
      // Both must contain the same authorization scope
      expect(countQ.sql, `${name} count query must contain scope`).toContain(scope.whereClause);
      expect(selectQ.sql, `${name} select query must contain scope`).toContain(scope.whereClause);
      // Both must have scope params in the same position
      const countScopeParams = countQ.params.slice(0, scope.params.length);
      const selectScopeParams = selectQ.params.slice(0, scope.params.length);
      expect(countScopeParams, `${name} count scope params`).toEqual(scope.params);
      expect(selectScopeParams, `${name} select scope params`).toEqual(scope.params);
    }
  });

  it('SUM and COUNT queries share same scope + filter', () => {
    const filter = "AND r.status IN (?,?) AND r.quote_submission_due_date IS NOT NULL";
    const filterParams = ['won', 'lost'];

    const count = buildScopedCountQuery(users.material, filter, filterParams);
    const sum = buildScopedSumQuery(users.material, 'COALESCE(r.total_quote_value, r.estimated_value)', filter, filterParams);

    // Same number of params (scope + filter)
    expect(count.params.length).toBe(sum.params.length);
    // Same param values
    expect(count.params).toEqual(sum.params);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// NO HARDCODED DEPARTMENT LOGIC
// ═══════════════════════════════════════════════════════════════════════════════

describe('Generic Implementation — No Department-Specific Hardcoding', () => {
  it('all restricted departments get identical WHERE clause structure', () => {
    const restricted = ['manufacturing_engineering', 'tool_engineering', 'material', 'sourcing', 'read_only'];
    const scopes = restricted.map(type => getAuthorizedRfqScope(users[type]));

    // All should have the same WHERE clause structure (only user_id differs)
    const firstClause = scopes[0].whereClause;
    for (const scope of scopes) {
      expect(scope.whereClause).toBe(firstClause);
    }
  });

  it('dynamic departments use same structure as static departments', () => {
    const staticScope = getAuthorizedRfqScope(users.material);
    const dynamicScope = getAuthorizedRfqScope(users.quality);
    expect(dynamicScope.whereClause).toBe(staticScope.whereClause);
    // Only the user_id params differ
    expect(dynamicScope.params[0]).toBe(staticScope.params[0]); // same company
  });

  it('adding a future department requires NO code changes', () => {
    // Simulating a future department that doesn't exist yet
    const futureDept: RfqScopeUser = {
      id: 'user-future-dept',
      company_id: COMPANY_A,
      access_type: 'rubber_compounding', // hypothetical new department
    };
    const scope = getAuthorizedRfqScope(futureDept);
    // Should get restricted scope (since it won't have view_all in the RBAC matrix)
    expect(scope.hasFullAccess).toBe(false);
    expect(scope.whereClause).toContain('rfq_department_tasks');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// PAGINATION AND SEARCH — ADDITIONAL FILTER SAFETY
// ═══════════════════════════════════════════════════════════════════════════════

describe('Pagination, Search, and Sort Safety', () => {
  it('LIMIT and OFFSET are separate from auth params', () => {
    const { params } = buildScopedSelectQuery(
      users.sourcing, 'r.id', '',
      '', [], 'r.created_at DESC', 10, 20
    );
    // Scope params (6) + LIMIT (1) + OFFSET (1) = 8
    expect(params.length).toBe(8);
    expect(params[params.length - 2]).toBe(10); // LIMIT
    expect(params[params.length - 1]).toBe(20); // OFFSET
  });

  it('search filter is parameterized, not interpolated', () => {
    const searchTerm = "%' OR 1=1 --"; // SQL injection attempt
    const { sql, params } = buildScopedCountQuery(
      users.sourcing,
      "AND (r.rfq_number LIKE ? OR r.part_name LIKE ?)",
      [`%${searchTerm}%`, `%${searchTerm}%`]
    );
    expect(sql).not.toContain(searchTerm);
    expect(params).toContain(`%${searchTerm}%`);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// REGRESSION: THE EXACT SCENARIO THAT CAUSED THE 500
// ═══════════════════════════════════════════════════════════════════════════════

describe('Regression: status_in filter with authorization subqueries', () => {
  it('restricted user + status_in=reviewing,parallel_review,consolidation produces valid SQL', () => {
    // This is EXACTLY the scenario that caused the production 500:
    // A user with view_assigned access visiting:
    // /workspace/rfqs/?status_in=reviewing,parallel_review,consolidation
    const user = users.manufacturing_engineering;
    const statuses = ['reviewing', 'parallel_review', 'consolidation'];
    const statusFilter = `AND r.status IN (${statuses.map(() => '?').join(',')})`;

    // COUNT query (was broken by regex replacement)
    const count = buildScopedCountQuery(user, statusFilter, statuses);
    expect(count.sql).toContain('SELECT COUNT(*) as c FROM rfqs r WHERE');
    expect(count.sql).toContain('rfq_department_tasks'); // auth scope present
    expect(count.sql).toContain('AND r.status IN (?,?,?)'); // filter present
    expect(count.sql).not.toContain('LEFT JOIN'); // count doesn't need JOIN unless filtering by customer

    // SUM query (was broken by regex replacement)
    const sum = buildScopedSumQuery(user, 'COALESCE(r.total_quote_value, r.estimated_value)', statusFilter, statuses);
    expect(sum.sql).toContain('SUM(');
    expect(sum.sql).toContain('rfq_department_tasks');

    // SELECT query (main listing)
    const select = buildScopedSelectQuery(
      user, 'r.id, r.rfq_number, r.status, c.company_name',
      'LEFT JOIN customers c ON r.customer_id = c.id',
      statusFilter, statuses, 'r.created_at DESC', 10, 0
    );
    expect(select.sql).toContain('LEFT JOIN customers c');
    expect(select.sql).toContain('rfq_department_tasks');
    expect(select.sql).toContain('ORDER BY r.created_at DESC');
    expect(select.sql).toContain('LIMIT ?');
  });

  it('full-access user + same status_in also produces valid SQL', () => {
    const user = users.product_development; // has view_all
    const statuses = ['reviewing', 'parallel_review', 'consolidation'];
    const statusFilter = `AND r.status IN (${statuses.map(() => '?').join(',')})`;

    const count = buildScopedCountQuery(user, statusFilter, statuses);
    expect(count.sql).toBe(`SELECT COUNT(*) as c FROM rfqs r WHERE r.company_id = ? AND r.status IN (?,?,?)`);
    expect(count.params).toEqual([COMPANY_A, 'reviewing', 'parallel_review', 'consolidation']);
  });

  it('no SQL contains regex artifacts or malformed fragments', () => {
    // Verify none of our queries contain common regex-failure artifacts
    for (const [name, user] of Object.entries(users)) {
      const scope = getAuthorizedRfqScope(user);
      expect(scope.whereClause, `${name}`).not.toContain('undefined');
      expect(scope.whereClause, `${name}`).not.toContain('NaN');
      expect(scope.whereClause, `${name}`).not.toMatch(/SELECT.*SELECT/); // no nested SELECT in WHERE
      // The subqueries are fine, but there shouldn't be a SELECT at the start of the WHERE
      expect(scope.whereClause.trimStart().startsWith('r.company_id'), `${name} WHERE must start with company_id`).toBe(true);
    }
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// EVERY USER TYPE — COMPREHENSIVE COVERAGE
// ═══════════════════════════════════════════════════════════════════════════════

describe('Every Access Type Produces Valid Scope', () => {
  const allTypes = [
    'admin', 'management', 'business_development', 'product_development',
    'customer_pricing', 'manufacturing_engineering', 'tool_engineering',
    'material', 'sourcing', 'read_only',
    // Dynamic
    'quality', 'compound_development',
  ];

  for (const type of allTypes) {
    it(`${type} produces non-empty, valid scope`, () => {
      const user: RfqScopeUser = { id: `user-${type}`, company_id: COMPANY_A, access_type: type };
      const scope = getAuthorizedRfqScope(user);

      expect(scope.whereClause).toBeTruthy();
      expect(scope.params.length).toBeGreaterThan(0);
      expect(scope.params[0]).toBe(COMPANY_A);

      // Must be usable in a query
      const { sql, params } = buildScopedCountQuery(user);
      expect(sql).toMatch(/^SELECT COUNT\(\*\) as c FROM rfqs r WHERE/);
      expect(params.length).toBeGreaterThan(0);
    });
  }
});

// ═══════════════════════════════════════════════════════════════════════════════
// DIRECTLY ASSIGNED vs DEPARTMENT-ASSIGNED
// ═══════════════════════════════════════════════════════════════════════════════

describe('Assignment Model — Directly Assigned vs Department Work', () => {
  it('restricted user scope includes user_id check (directly created RFQs)', () => {
    const scope = getAuthorizedRfqScope(users.material);
    expect(scope.whereClause).toContain('r.user_id = ?');
  });

  it('restricted user scope includes department task check (department-assigned)', () => {
    const scope = getAuthorizedRfqScope(users.material);
    expect(scope.whereClause).toContain('rfq_department_tasks');
    expect(scope.whereClause).toContain('assigned_to = ?');
  });

  it('restricted user scope includes parallel review check (review-assigned)', () => {
    const scope = getAuthorizedRfqScope(users.material);
    expect(scope.whereClause).toContain('rfq_parallel_reviews');
    expect(scope.whereClause).toContain('assigned_user_id = ?');
  });

  it('all three assignment types are OR-connected (any one grants visibility)', () => {
    const scope = getAuthorizedRfqScope(users.material);
    // The three conditions should be OR-connected within an AND group
    expect(scope.whereClause).toContain(' OR ');
  });

  it('full-access users do NOT have assignment-based restrictions', () => {
    const scope = getAuthorizedRfqScope(users.admin);
    expect(scope.whereClause).not.toContain('rfq_department_tasks');
    expect(scope.whereClause).not.toContain('rfq_parallel_reviews');
    expect(scope.whereClause).not.toContain('r.user_id = ?');
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// AUTHORIZATION RULE CONSISTENCY WITH RBAC
// ═══════════════════════════════════════════════════════════════════════════════

describe('Consistency with RBAC Matrix', () => {
  it('canViewAllRfqs determines hasFullAccess consistently', async () => {
    // Import the actual RBAC check (ESM module)
    const { canViewAllRfqs } = await import('../src/lib/rbac');

    for (const [name, user] of Object.entries(users)) {
      if (!user.access_type) continue;
      const rbacFull = canViewAllRfqs(user.access_type);
      const scope = getAuthorizedRfqScope(user);
      expect(
        scope.hasFullAccess,
        `${name} (${user.access_type}): scope.hasFullAccess=${scope.hasFullAccess} but canViewAllRfqs=${rbacFull}`
      ).toBe(rbacFull);
    }
  });
});
