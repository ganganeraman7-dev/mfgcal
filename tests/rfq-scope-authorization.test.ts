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
        // Must contain parallel review check (uses assigned_to column, not assigned_user_id)
        expect(scope.whereClause).toContain('rfq_parallel_reviews');
        expect(scope.whereClause).toContain('assigned_to = ?');
        // Params: company_id, user_id, user_id (dept tasks), company_id (dept tasks), user_id (parallel reviews)
        // Note: rfq_parallel_reviews does NOT have a company_id column — company isolation
        // is enforced by the outer r.company_id = ? since reviews link via rfq_id → rfqs.
        expect(scope.params.length).toBe(5);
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
      expect(params.length).toBe(5);
    });

    it('appends additional WHERE conditions without breaking', () => {
      const { sql, params } = buildScopedCountQuery(
        users.material,
        "AND r.status IN (?,?,?)",
        ['reviewing', 'parallel_review', 'consolidation']
      );
      expect(sql).toContain("AND r.status IN (?,?,?)");
      expect(params.length).toBe(8); // 5 scope + 3 filter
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
    expect(params.length).toBe(5); // just scope params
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
    // Scope params (5) + LIMIT (1) + OFFSET (1) = 7
    expect(params.length).toBe(7);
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
    // Uses the correct column name: assigned_to (not assigned_user_id)
    expect(scope.whereClause).toContain('assigned_to = ?');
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


// ═══════════════════════════════════════════════════════════════════════════════
// ROUTE SIMULATION TESTS — /workspace/rfqs/ for ALL roles
// ═══════════════════════════════════════════════════════════════════════════════

describe('Route Simulation — /workspace/rfqs/ (all roles)', () => {
  const ALL_ROLES = [
    'admin', 'management', 'business_development', 'product_development',
    'customer_pricing', 'manufacturing_engineering', 'tool_engineering',
    'material', 'sourcing', 'read_only', 'quality', 'compound_development',
  ];

  const VIEW_ALL_ROLES = ['admin', 'management', 'business_development', 'product_development', 'customer_pricing'];
  const VIEW_ASSIGNED_ROLES = ['manufacturing_engineering', 'tool_engineering', 'material', 'sourcing', 'read_only', 'quality', 'compound_development'];

  describe('GET /workspace/rfqs/ — no filters (listing page load)', () => {
    for (const role of ALL_ROLES) {
      it(`${role}: produces valid listing + count queries`, () => {
        const user: RfqScopeUser = { id: `user-${role}`, company_id: COMPANY_A, access_type: role };

        // Simulate listing page: count for pagination header
        const count = buildScopedCountQuery(user);
        expect(count.sql).toMatch(/^SELECT COUNT\(\*\) as c FROM rfqs r WHERE/);
        expect(count.params.length).toBeGreaterThan(0);

        // Simulate listing page: paginated SELECT
        const select = buildScopedSelectQuery(
          user,
          'r.id, r.rfq_number, r.status, r.part_name, r.created_at, c.company_name',
          'LEFT JOIN customers c ON r.customer_id = c.id',
          '', [], 'r.created_at DESC', 25, 0
        );
        expect(select.sql).toContain('SELECT r.id');
        expect(select.sql).toContain('LEFT JOIN customers c');
        expect(select.sql).toContain('ORDER BY r.created_at DESC');
        expect(select.sql).toContain('LIMIT ?');
        expect(select.sql).toContain('OFFSET ?');

        // Verify no malformed SQL
        expect(select.sql).not.toContain('undefined');
        expect(select.sql).not.toContain('NaN');
        expect(select.sql).not.toMatch(/WHERE\s*AND/);
        expect(select.sql).not.toMatch(/WHERE\s*$/);
      });
    }
  });

  describe('GET /workspace/rfqs/?status_in=reviewing,parallel_review,consolidation', () => {
    const statuses = ['reviewing', 'parallel_review', 'consolidation'];
    const statusFilter = `AND r.status IN (${statuses.map(() => '?').join(',')})`;

    for (const role of ALL_ROLES) {
      it(`${role}: produces valid filtered listing + count queries`, () => {
        const user: RfqScopeUser = { id: `user-${role}`, company_id: COMPANY_A, access_type: role };

        // Count query with filter
        const count = buildScopedCountQuery(user, statusFilter, statuses);
        expect(count.sql).toContain('AND r.status IN (?,?,?)');
        expect(count.sql).toMatch(/^SELECT COUNT\(\*\) as c FROM rfqs r WHERE/);

        if (VIEW_ALL_ROLES.includes(role)) {
          expect(count.params).toEqual([COMPANY_A, ...statuses]);
        } else {
          expect(count.params.length).toBe(8); // 5 scope + 3 statuses
          expect(count.params.slice(5)).toEqual(statuses);
        }

        // Select query with filter
        const select = buildScopedSelectQuery(
          user,
          'r.id, r.rfq_number, r.status, c.company_name',
          'LEFT JOIN customers c ON r.customer_id = c.id',
          statusFilter, statuses, 'r.created_at DESC', 25, 0
        );
        expect(select.sql).toContain('AND r.status IN (?,?,?)');
        expect(select.sql).toContain('ORDER BY r.created_at DESC');
        expect(select.sql).toContain('LIMIT ?');
      });
    }
  });

  describe('GET /workspace/rfqs/?status_in=open (single status filter)', () => {
    for (const role of ALL_ROLES) {
      it(`${role}: single status filter produces valid SQL`, () => {
        const user: RfqScopeUser = { id: `user-${role}`, company_id: COMPANY_A, access_type: role };
        const { sql, params } = buildScopedCountQuery(user, 'AND r.status = ?', ['open']);
        expect(sql).toContain('AND r.status = ?');
        expect(params[params.length - 1]).toBe('open');
      });
    }
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// KPI QUERY TESTS — all KPI modes × all roles
// ═══════════════════════════════════════════════════════════════════════════════

describe('KPI Query Tests — All Modes × All Roles', () => {
  const ALL_ROLES = [
    'admin', 'management', 'business_development', 'product_development',
    'customer_pricing', 'manufacturing_engineering', 'tool_engineering',
    'material', 'sourcing', 'read_only', 'quality', 'compound_development',
  ];

  // KPI mode definitions matching the workspace dashboard
  const KPI_MODES: Record<string, { where: string; params: any[] }> = {
    default: { where: '', params: [] },
    status_open: { where: "AND r.status = ?", params: ['open'] },
    stage_engineering: { where: "AND r.status IN (?,?,?)", params: ['reviewing', 'parallel_review', 'consolidation'] },
    stage_commercial: { where: "AND r.status IN (?,?)", params: ['pricing', 'final_review'] },
    status_won: { where: "AND r.status = ?", params: ['won'] },
    status_lost: { where: "AND r.status = ?", params: ['lost'] },
    customer: { where: "AND r.customer_id = ?", params: ['cust-123'] },
    due_overdue: { where: "AND r.quote_submission_due_date < date('now') AND r.status NOT IN (?,?,?)", params: ['won', 'lost', 'cancelled'] },
    due_this_week: { where: "AND r.quote_submission_due_date BETWEEN date('now') AND date('now', '+7 days') AND r.status NOT IN (?,?,?)", params: ['won', 'lost', 'cancelled'] },
    priority: { where: "AND r.priority = ?", params: ['high'] },
    value: { where: "AND COALESCE(r.total_quote_value, r.estimated_value) >= ?", params: [100000] },
    year: { where: "AND strftime('%Y', r.created_at) = ?", params: ['2026'] },
  };

  for (const [mode, { where, params: filterParams }] of Object.entries(KPI_MODES)) {
    describe(`KPI mode: ${mode}`, () => {
      for (const role of ALL_ROLES) {
        it(`${role}: COUNT query is valid`, () => {
          const user: RfqScopeUser = { id: `user-${role}`, company_id: COMPANY_A, access_type: role };
          const { sql, params } = buildScopedCountQuery(user, where, filterParams);

          // Valid SQL structure
          expect(sql).toMatch(/^SELECT COUNT\(\*\) as c FROM rfqs r WHERE/);
          expect(sql).not.toContain('undefined');
          expect(sql).not.toMatch(/WHERE\s*$/);

          // Correct param count
          const scope = getAuthorizedRfqScope(user);
          expect(params.length).toBe(scope.params.length + filterParams.length);
        });

        it(`${role}: SUM query is valid`, () => {
          const user: RfqScopeUser = { id: `user-${role}`, company_id: COMPANY_A, access_type: role };
          const { sql, params } = buildScopedSumQuery(
            user,
            'COALESCE(r.total_quote_value, r.estimated_value)',
            where,
            filterParams
          );

          expect(sql).toContain('SUM(');
          expect(sql).toContain('COALESCE(SUM(');
          expect(sql).toContain('FROM rfqs r WHERE');
          expect(sql).not.toContain('undefined');

          const scope = getAuthorizedRfqScope(user);
          expect(params.length).toBe(scope.params.length + filterParams.length);
        });

        it(`${role}: AVG query is valid`, () => {
          const user: RfqScopeUser = { id: `user-${role}`, company_id: COMPANY_A, access_type: role };
          const { sql, params } = buildScopedAvgQuery(
            user,
            "julianday('now') - julianday(r.created_at)",
            where,
            filterParams
          );

          expect(sql).toContain('AVG(');
          expect(sql).toContain('FROM rfqs r WHERE');
          expect(sql).not.toContain('undefined');

          const scope = getAuthorizedRfqScope(user);
          expect(params.length).toBe(scope.params.length + filterParams.length);
        });
      }
    });
  }
});

// ═══════════════════════════════════════════════════════════════════════════════
// EDGE CASES — Zero, One, Many RFQs and boundary conditions
// ═══════════════════════════════════════════════════════════════════════════════

describe('Edge Cases — Zero, One, Many RFQs', () => {
  it('brand new user with zero assignments gets valid scope', () => {
    const newUser: RfqScopeUser = {
      id: 'brand-new-user-no-data',
      company_id: COMPANY_A,
      access_type: 'sourcing',
    };
    const scope = getAuthorizedRfqScope(newUser);
    expect(scope.whereClause).toBeTruthy();
    expect(scope.params).toEqual([COMPANY_A, 'brand-new-user-no-data', 'brand-new-user-no-data', COMPANY_A, 'brand-new-user-no-data']);

    // COUNT would yield 0 but the SQL is valid
    const { sql } = buildScopedCountQuery(newUser);
    expect(sql).toMatch(/^SELECT COUNT\(\*\) as c FROM rfqs r WHERE/);
  });

  it('user ID with special characters produces valid params (not injected into SQL)', () => {
    const user: RfqScopeUser = {
      id: "user-with-'quotes'-and-\"doubles\"",
      company_id: "company-with-;semicolons",
      access_type: 'material',
    };
    const scope = getAuthorizedRfqScope(user);
    // Special chars are in params (safely bound), not in the SQL template
    expect(scope.whereClause).not.toContain("'quotes'");
    expect(scope.whereClause).not.toContain(';semicolons');
    expect(scope.params).toContain("user-with-'quotes'-and-\"doubles\"");
    expect(scope.params[0]).toBe("company-with-;semicolons");
  });

  it('extremely long user ID does not break SQL structure', () => {
    const longId = 'x'.repeat(500);
    const user: RfqScopeUser = { id: longId, company_id: COMPANY_A, access_type: 'tool_engineering' };
    const scope = getAuthorizedRfqScope(user);
    expect(scope.params).toContain(longId);
    expect(scope.whereClause).not.toContain(longId); // it's parameterized
  });

  it('multiple companies with same user name get isolated scopes', () => {
    const userA: RfqScopeUser = { id: 'shared-name', company_id: 'company-1', access_type: 'admin' };
    const userB: RfqScopeUser = { id: 'shared-name', company_id: 'company-2', access_type: 'admin' };

    const scopeA = getAuthorizedRfqScope(userA);
    const scopeB = getAuthorizedRfqScope(userB);

    expect(scopeA.params[0]).toBe('company-1');
    expect(scopeB.params[0]).toBe('company-2');
    expect(scopeA.params[0]).not.toBe(scopeB.params[0]);
  });

  it('restricted users from different companies have completely isolated scopes', () => {
    const userA: RfqScopeUser = { id: 'eng-1', company_id: 'company-alpha', access_type: 'manufacturing_engineering' };
    const userB: RfqScopeUser = { id: 'eng-2', company_id: 'company-beta', access_type: 'manufacturing_engineering' };

    const scopeA = getAuthorizedRfqScope(userA);
    const scopeB = getAuthorizedRfqScope(userB);

    // Same WHERE clause structure
    expect(scopeA.whereClause).toBe(scopeB.whereClause);
    // Different params (different companies and users)
    expect(scopeA.params[0]).toBe('company-alpha');
    expect(scopeB.params[0]).toBe('company-beta');
    expect(scopeA.params[1]).toBe('eng-1');
    expect(scopeB.params[1]).toBe('eng-2');
  });

  it('empty status_in filter does not produce "IN ()" SQL', () => {
    const user: RfqScopeUser = { id: 'u1', company_id: COMPANY_A, access_type: 'sourcing' };
    // Empty additional filter
    const { sql } = buildScopedCountQuery(user, '', []);
    expect(sql).not.toContain('IN ()');
    expect(sql).not.toMatch(/AND\s*$/);
  });

  it('many statuses in filter produce correct placeholder count', () => {
    const user: RfqScopeUser = { id: 'u1', company_id: COMPANY_A, access_type: 'material' };
    const manyStatuses = ['open', 'reviewing', 'parallel_review', 'consolidation', 'pricing', 'final_review', 'won', 'lost', 'cancelled'];
    const placeholders = manyStatuses.map(() => '?').join(',');
    const filter = `AND r.status IN (${placeholders})`;

    const { sql, params } = buildScopedCountQuery(user, filter, manyStatuses);
    expect(sql).toContain(`IN (${placeholders})`);
    expect(params.length).toBe(5 + manyStatuses.length); // scope + statuses
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// PARALLEL REVIEW SUBQUERY — Column Name Verification
// ═══════════════════════════════════════════════════════════════════════════════

describe('Parallel Review Subquery — Correct Column Names', () => {
  const restrictedUser: RfqScopeUser = { id: 'user-review', company_id: COMPANY_A, access_type: 'material' };

  it('uses "assigned_to" NOT "assigned_user_id" in rfq_parallel_reviews', () => {
    const scope = getAuthorizedRfqScope(restrictedUser);
    // The parallel reviews subquery must use assigned_to
    expect(scope.whereClause).toContain('rfq_parallel_reviews WHERE assigned_to = ?');
    // Must NOT use the old incorrect column name
    expect(scope.whereClause).not.toContain('assigned_user_id');
  });

  it('uses "assigned_to" NOT "assigned_user_id" in rfq_department_tasks', () => {
    const scope = getAuthorizedRfqScope(restrictedUser);
    expect(scope.whereClause).toContain('rfq_department_tasks WHERE assigned_to = ?');
    expect(scope.whereClause).not.toContain('assigned_user_id');
  });

  it('rfq_parallel_reviews subquery does NOT reference company_id', () => {
    const scope = getAuthorizedRfqScope(restrictedUser);
    // Extract the parallel_reviews subquery portion
    const parallelReviewMatch = scope.whereClause.match(/SELECT rfq_id FROM rfq_parallel_reviews[^)]+/);
    expect(parallelReviewMatch).not.toBeNull();
    const parallelReviewSubquery = parallelReviewMatch![0];
    // Should NOT contain company_id since that column doesn't exist on rfq_parallel_reviews
    expect(parallelReviewSubquery).not.toContain('company_id');
  });

  it('rfq_department_tasks subquery DOES reference company_id', () => {
    const scope = getAuthorizedRfqScope(restrictedUser);
    // Extract the department_tasks subquery portion
    const deptTaskMatch = scope.whereClause.match(/SELECT rfq_id FROM rfq_department_tasks[^)]+/);
    expect(deptTaskMatch).not.toBeNull();
    const deptTaskSubquery = deptTaskMatch![0];
    // Department tasks DO have company_id column
    expect(deptTaskSubquery).toContain('company_id');
  });

  it('parallel reviews scope is correct for ALL restricted roles', () => {
    const restrictedRoles = ['manufacturing_engineering', 'tool_engineering', 'material', 'sourcing', 'read_only', 'quality', 'compound_development'];

    for (const role of restrictedRoles) {
      const user: RfqScopeUser = { id: `user-${role}`, company_id: COMPANY_A, access_type: role };
      const scope = getAuthorizedRfqScope(user);

      const parallelPart = scope.whereClause.match(/SELECT rfq_id FROM rfq_parallel_reviews[^)]+/);
      expect(parallelPart, `${role}: parallel_reviews subquery must exist`).not.toBeNull();
      expect(parallelPart![0], `${role}: must use assigned_to`).toContain('assigned_to');
      expect(parallelPart![0], `${role}: must NOT use company_id`).not.toContain('company_id');
      expect(parallelPart![0], `${role}: must NOT use assigned_user_id`).not.toContain('assigned_user_id');
    }
  });

  it('full-access users do NOT have parallel review subquery at all', () => {
    const fullRoles = ['admin', 'management', 'business_development', 'product_development', 'customer_pricing'];

    for (const role of fullRoles) {
      const user: RfqScopeUser = { id: `user-${role}`, company_id: COMPANY_A, access_type: role };
      const scope = getAuthorizedRfqScope(user);
      expect(scope.whereClause).not.toContain('rfq_parallel_reviews');
      expect(scope.whereClause).not.toContain('rfq_department_tasks');
    }
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// COMPANY ISOLATION — Cross-Company Access Impossible
// ═══════════════════════════════════════════════════════════════════════════════

describe('Company Isolation — Cross-Company Access Prevention', () => {
  const companies = ['company-alpha', 'company-beta', 'company-gamma'];
  const roles = ['admin', 'management', 'material', 'sourcing', 'quality'];

  for (const company of companies) {
    for (const role of roles) {
      it(`${role}@${company}: scope params ALWAYS bind their own company_id first`, () => {
        const user: RfqScopeUser = { id: `user-${role}-${company}`, company_id: company, access_type: role };
        const scope = getAuthorizedRfqScope(user);

        // First param is always the user's own company
        expect(scope.params[0]).toBe(company);

        // For restricted users, check that company_id in dept tasks also matches
        if (!scope.hasFullAccess) {
          // Params: [company_id, user_id, user_id, company_id, user_id]
          expect(scope.params[3]).toBe(company); // company_id in department_tasks subquery
        }
      });
    }
  }

  it('parallel review visibility is implicitly company-isolated via rfq_id → rfqs join', () => {
    // The rfq_parallel_reviews table does NOT have company_id
    // Company isolation is enforced by the outer r.company_id = ? clause
    // because parallel reviews reference rfqs via rfq_id, and the outer
    // WHERE already restricts to the user's company's RFQs
    const user: RfqScopeUser = { id: 'eng-1', company_id: 'company-x', access_type: 'tool_engineering' };
    const scope = getAuthorizedRfqScope(user);

    // The outer clause enforces: r.company_id = 'company-x'
    expect(scope.whereClause).toMatch(/^r\.company_id = \?/);
    expect(scope.params[0]).toBe('company-x');

    // The IN subquery only checks: r.id IN (SELECT rfq_id FROM rfq_parallel_reviews WHERE assigned_to = ?)
    // Since the outer clause limits r to company-x's RFQs, the user can only see
    // parallel reviews for RFQs that belong to their company
    const parallelPart = scope.whereClause.match(/SELECT rfq_id FROM rfq_parallel_reviews[^)]+/);
    expect(parallelPart![0]).not.toContain('company_id');
  });

  it('a user cannot see another company RFQs even with matching parallel review assignments', () => {
    // User from company-alpha
    const userAlpha: RfqScopeUser = { id: 'shared-engineer', company_id: 'company-alpha', access_type: 'manufacturing_engineering' };
    // Same user ID but different company (impossible in practice but verifies scope isolation)
    const userBeta: RfqScopeUser = { id: 'shared-engineer', company_id: 'company-beta', access_type: 'manufacturing_engineering' };

    const scopeAlpha = getAuthorizedRfqScope(userAlpha);
    const scopeBeta = getAuthorizedRfqScope(userBeta);

    // Both will have r.company_id = ? as the OUTER constraint
    // Even if both users have parallel review entries, they can only see
    // their own company's RFQs due to the outer r.company_id = ?
    expect(scopeAlpha.params[0]).toBe('company-alpha');
    expect(scopeBeta.params[0]).toBe('company-beta');
    expect(scopeAlpha.params[0]).not.toBe(scopeBeta.params[0]);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// FILTER COMBINATIONS — All combinations produce valid SQL for restricted users
// ═══════════════════════════════════════════════════════════════════════════════

describe('Filter Combinations — Valid SQL for Restricted Users', () => {
  const restrictedUser: RfqScopeUser = { id: 'filter-test-user', company_id: COMPANY_A, access_type: 'sourcing' };
  const fullAccessUser: RfqScopeUser = { id: 'filter-test-admin', company_id: COMPANY_A, access_type: 'admin' };

  const FILTER_FRAGMENTS: Record<string, { where: string; params: any[] }> = {
    search: { where: "AND (r.rfq_number LIKE ? OR r.part_name LIKE ? OR r.description LIKE ?)", params: ['%bolt%', '%bolt%', '%bolt%'] },
    status_single: { where: "AND r.status = ?", params: ['reviewing'] },
    status_multi: { where: "AND r.status IN (?,?,?)", params: ['reviewing', 'parallel_review', 'consolidation'] },
    customer: { where: "AND r.customer_id = ?", params: ['cust-abc'] },
    priority_high: { where: "AND r.priority = ?", params: ['high'] },
    priority_low: { where: "AND r.priority = ?", params: ['low'] },
    value_gt: { where: "AND COALESCE(r.total_quote_value, r.estimated_value) >= ?", params: [50000] },
    value_lt: { where: "AND COALESCE(r.total_quote_value, r.estimated_value) <= ?", params: [10000] },
    year: { where: "AND strftime('%Y', r.created_at) = ?", params: ['2026'] },
    date_range: { where: "AND r.created_at BETWEEN ? AND ?", params: ['2026-01-01', '2026-06-30'] },
    due_overdue: { where: "AND r.quote_submission_due_date < date('now') AND r.status NOT IN (?,?,?)", params: ['won', 'lost', 'cancelled'] },
    due_this_week: { where: "AND r.quote_submission_due_date BETWEEN date('now') AND date('now', '+7 days')", params: [] },
  };

  describe('Individual filters', () => {
    for (const [filterName, { where, params: filterParams }] of Object.entries(FILTER_FRAGMENTS)) {
      it(`restricted user + ${filterName}: valid SQL`, () => {
        const { sql, params } = buildScopedCountQuery(restrictedUser, where, filterParams);
        expect(sql).toMatch(/^SELECT COUNT\(\*\) as c FROM rfqs r WHERE/);
        expect(sql).toContain('rfq_department_tasks');
        expect(sql).toContain('rfq_parallel_reviews');
        expect(params.length).toBe(5 + filterParams.length);
        expect(sql).not.toMatch(/WHERE\s*AND/);
        expect(sql).not.toContain('undefined');
      });

      it(`full access user + ${filterName}: valid SQL`, () => {
        const { sql, params } = buildScopedCountQuery(fullAccessUser, where, filterParams);
        expect(sql).toMatch(/^SELECT COUNT\(\*\) as c FROM rfqs r WHERE r\.company_id = \?/);
        expect(params.length).toBe(1 + filterParams.length);
      });
    }
  });

  describe('Combined filters (multiple simultaneous)', () => {
    it('search + status + customer: valid SQL for restricted user', () => {
      const combinedWhere = [
        FILTER_FRAGMENTS.search.where,
        FILTER_FRAGMENTS.status_multi.where,
        FILTER_FRAGMENTS.customer.where,
      ].join(' ');
      const combinedParams = [
        ...FILTER_FRAGMENTS.search.params,
        ...FILTER_FRAGMENTS.status_multi.params,
        ...FILTER_FRAGMENTS.customer.params,
      ];

      const { sql, params } = buildScopedCountQuery(restrictedUser, combinedWhere, combinedParams);
      expect(sql).toContain('rfq_department_tasks');
      expect(sql).toContain('r.rfq_number LIKE ?');
      expect(sql).toContain('r.status IN (?,?,?)');
      expect(sql).toContain('r.customer_id = ?');
      expect(params.length).toBe(5 + combinedParams.length);
    });

    it('search + priority + value + year: valid SQL for restricted user', () => {
      const combinedWhere = [
        FILTER_FRAGMENTS.search.where,
        FILTER_FRAGMENTS.priority_high.where,
        FILTER_FRAGMENTS.value_gt.where,
        FILTER_FRAGMENTS.year.where,
      ].join(' ');
      const combinedParams = [
        ...FILTER_FRAGMENTS.search.params,
        ...FILTER_FRAGMENTS.priority_high.params,
        ...FILTER_FRAGMENTS.value_gt.params,
        ...FILTER_FRAGMENTS.year.params,
      ];

      const { sql, params } = buildScopedCountQuery(restrictedUser, combinedWhere, combinedParams);
      expect(params.length).toBe(5 + combinedParams.length);
      expect(sql).toContain('rfq_parallel_reviews');
    });

    it('status + date_range + due_overdue: valid SQL for restricted user', () => {
      const combinedWhere = [
        FILTER_FRAGMENTS.status_multi.where,
        FILTER_FRAGMENTS.date_range.where,
        FILTER_FRAGMENTS.due_overdue.where,
      ].join(' ');
      const combinedParams = [
        ...FILTER_FRAGMENTS.status_multi.params,
        ...FILTER_FRAGMENTS.date_range.params,
        ...FILTER_FRAGMENTS.due_overdue.params,
      ];

      const { sql, params } = buildScopedCountQuery(restrictedUser, combinedWhere, combinedParams);
      expect(params.length).toBe(5 + combinedParams.length);
      expect(sql).not.toMatch(/WHERE\s*AND/);
    });

    it('ALL filters combined: valid SQL for restricted user', () => {
      const allWheres = Object.values(FILTER_FRAGMENTS).map(f => f.where).join(' ');
      const allParams = Object.values(FILTER_FRAGMENTS).flatMap(f => f.params);

      const { sql, params } = buildScopedCountQuery(restrictedUser, allWheres, allParams);
      expect(sql).toMatch(/^SELECT COUNT\(\*\) as c FROM rfqs r WHERE/);
      expect(sql).toContain('rfq_department_tasks');
      expect(sql).toContain('rfq_parallel_reviews');
      expect(params.length).toBe(5 + allParams.length);
      expect(sql).not.toContain('undefined');
      expect(sql).not.toContain('NaN');
    });

    it('ALL filters combined: valid SQL for full access user', () => {
      const allWheres = Object.values(FILTER_FRAGMENTS).map(f => f.where).join(' ');
      const allParams = Object.values(FILTER_FRAGMENTS).flatMap(f => f.params);

      const { sql, params } = buildScopedCountQuery(fullAccessUser, allWheres, allParams);
      expect(sql).toMatch(/^SELECT COUNT\(\*\) as c FROM rfqs r WHERE r\.company_id = \?/);
      expect(params.length).toBe(1 + allParams.length);
      expect(params[0]).toBe(COMPANY_A);
    });
  });

  describe('SELECT queries with combined filters', () => {
    it('restricted user: paginated SELECT with all filters', () => {
      const combinedWhere = [
        FILTER_FRAGMENTS.search.where,
        FILTER_FRAGMENTS.status_multi.where,
        FILTER_FRAGMENTS.customer.where,
        FILTER_FRAGMENTS.priority_high.where,
      ].join(' ');
      const combinedParams = [
        ...FILTER_FRAGMENTS.search.params,
        ...FILTER_FRAGMENTS.status_multi.params,
        ...FILTER_FRAGMENTS.customer.params,
        ...FILTER_FRAGMENTS.priority_high.params,
      ];

      const { sql, params } = buildScopedSelectQuery(
        restrictedUser,
        'r.id, r.rfq_number, r.status, r.priority, c.company_name',
        'LEFT JOIN customers c ON r.customer_id = c.id',
        combinedWhere,
        combinedParams,
        'r.created_at DESC',
        25,
        50
      );

      expect(sql).toContain('SELECT r.id, r.rfq_number');
      expect(sql).toContain('LEFT JOIN customers c');
      expect(sql).toContain('rfq_department_tasks');
      expect(sql).toContain('ORDER BY r.created_at DESC');
      expect(sql).toContain('LIMIT ?');
      expect(sql).toContain('OFFSET ?');
      // 5 scope + filter params + LIMIT + OFFSET
      expect(params.length).toBe(5 + combinedParams.length + 2);
      expect(params[params.length - 2]).toBe(25); // LIMIT
      expect(params[params.length - 1]).toBe(50); // OFFSET
    });
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SQL STRUCTURE VALIDATION — No malformed WHERE, params alignment
// ═══════════════════════════════════════════════════════════════════════════════

describe('SQL Structure Validation', () => {
  const ALL_ROLES = [
    'admin', 'management', 'business_development', 'product_development',
    'customer_pricing', 'manufacturing_engineering', 'tool_engineering',
    'material', 'sourcing', 'read_only', 'quality', 'compound_development',
  ];

  describe('WHERE clause structural integrity', () => {
    for (const role of ALL_ROLES) {
      it(`${role}: no malformed WHERE clause patterns`, () => {
        const user: RfqScopeUser = { id: `u-${role}`, company_id: COMPANY_A, access_type: role };
        const scope = getAuthorizedRfqScope(user);

        // No double WHERE
        expect(scope.whereClause).not.toMatch(/WHERE.*WHERE/);
        // Starts with r.company_id = ?
        expect(scope.whereClause.trimStart().startsWith('r.company_id = ?')).toBe(true);
        // No trailing AND or OR
        expect(scope.whereClause.trim()).not.toMatch(/\b(AND|OR)\s*$/);
        // No leading AND or OR
        expect(scope.whereClause.trim()).not.toMatch(/^\s*(AND|OR)\b/);
        // Balanced parentheses
        const openParens = (scope.whereClause.match(/\(/g) || []).length;
        const closeParens = (scope.whereClause.match(/\)/g) || []).length;
        expect(openParens).toBe(closeParens);
      });
    }
  });

  describe('Parameter count matches placeholder count', () => {
    for (const role of ALL_ROLES) {
      it(`${role}: params count equals ? count in whereClause`, () => {
        const user: RfqScopeUser = { id: `u-${role}`, company_id: COMPANY_A, access_type: role };
        const scope = getAuthorizedRfqScope(user);

        const placeholderCount = (scope.whereClause.match(/\?/g) || []).length;
        expect(scope.params.length).toBe(placeholderCount);
      });

      it(`${role}: full COUNT query params match total ? placeholders`, () => {
        const user: RfqScopeUser = { id: `u-${role}`, company_id: COMPANY_A, access_type: role };
        const filter = "AND r.status IN (?,?) AND r.priority = ?";
        const filterParams = ['reviewing', 'consolidation', 'high'];

        const { sql, params } = buildScopedCountQuery(user, filter, filterParams);
        const placeholderCount = (sql.match(/\?/g) || []).length;
        expect(params.length).toBe(placeholderCount);
      });

      it(`${role}: full SELECT query params match total ? placeholders`, () => {
        const user: RfqScopeUser = { id: `u-${role}`, company_id: COMPANY_A, access_type: role };
        const { sql, params } = buildScopedSelectQuery(
          user,
          'r.id, r.status',
          'LEFT JOIN customers c ON r.customer_id = c.id',
          'AND r.status = ? AND r.customer_id = ?',
          ['open', 'cust-1'],
          'r.created_at DESC',
          10,
          0
        );
        const placeholderCount = (sql.match(/\?/g) || []).length;
        expect(params.length).toBe(placeholderCount);
      });

      it(`${role}: SUM query params match total ? placeholders`, () => {
        const user: RfqScopeUser = { id: `u-${role}`, company_id: COMPANY_A, access_type: role };
        const { sql, params } = buildScopedSumQuery(
          user,
          'r.estimated_value',
          "AND r.status = ?",
          ['won']
        );
        const placeholderCount = (sql.match(/\?/g) || []).length;
        expect(params.length).toBe(placeholderCount);
      });

      it(`${role}: AVG query params match total ? placeholders`, () => {
        const user: RfqScopeUser = { id: `u-${role}`, company_id: COMPANY_A, access_type: role };
        const { sql, params } = buildScopedAvgQuery(
          user,
          "julianday('now') - julianday(r.created_at)",
          "AND r.status NOT IN (?,?)",
          ['cancelled', 'lost']
        );
        const placeholderCount = (sql.match(/\?/g) || []).length;
        expect(params.length).toBe(placeholderCount);
      });
    }
  });

  describe('No extra or missing params in complete queries', () => {
    it('restricted user with no filter: exactly 5 params', () => {
      const user: RfqScopeUser = { id: 'u1', company_id: COMPANY_A, access_type: 'sourcing' };
      const { sql, params } = buildScopedCountQuery(user);
      const placeholders = (sql.match(/\?/g) || []).length;
      expect(params.length).toBe(5);
      expect(placeholders).toBe(5);
    });

    it('full access user with no filter: exactly 1 param', () => {
      const user: RfqScopeUser = { id: 'u1', company_id: COMPANY_A, access_type: 'admin' };
      const { sql, params } = buildScopedCountQuery(user);
      const placeholders = (sql.match(/\?/g) || []).length;
      expect(params.length).toBe(1);
      expect(placeholders).toBe(1);
    });

    it('restricted user with LIMIT/OFFSET: scope + LIMIT + OFFSET params', () => {
      const user: RfqScopeUser = { id: 'u1', company_id: COMPANY_A, access_type: 'read_only' };
      const { sql, params } = buildScopedSelectQuery(user, 'r.id', '', '', [], 'r.created_at DESC', 10, 0);
      const placeholders = (sql.match(/\?/g) || []).length;
      expect(params.length).toBe(7); // 5 scope + 1 LIMIT + 1 OFFSET
      expect(placeholders).toBe(7);
    });
  });

  describe('SQL keyword ordering', () => {
    for (const role of ALL_ROLES) {
      it(`${role}: SELECT...FROM...WHERE...ORDER BY...LIMIT ordering is correct`, () => {
        const user: RfqScopeUser = { id: `u-${role}`, company_id: COMPANY_A, access_type: role };
        const { sql } = buildScopedSelectQuery(
          user, 'r.id', '', 'AND r.status = ?', ['open'], 'r.created_at DESC', 10, 0
        );

        const selectIdx = sql.indexOf('SELECT');
        const fromIdx = sql.indexOf('FROM');
        const whereIdx = sql.indexOf('WHERE');
        const orderIdx = sql.indexOf('ORDER BY');
        const limitIdx = sql.indexOf('LIMIT');

        expect(selectIdx).toBeLessThan(fromIdx);
        expect(fromIdx).toBeLessThan(whereIdx);
        expect(whereIdx).toBeLessThan(orderIdx);
        expect(orderIdx).toBeLessThan(limitIdx);
      });
    }
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SCOPE PARAM ORDERING — Verifies exact param positions
// ═══════════════════════════════════════════════════════════════════════════════

describe('Scope Param Ordering Verification', () => {
  it('restricted user params are in exact expected order: [company_id, user_id, user_id, company_id, user_id]', () => {
    const user: RfqScopeUser = { id: 'test-user-id', company_id: 'test-company-id', access_type: 'material' };
    const scope = getAuthorizedRfqScope(user);

    expect(scope.params).toEqual([
      'test-company-id', // r.company_id = ?
      'test-user-id',    // r.user_id = ?
      'test-user-id',    // rfq_department_tasks WHERE assigned_to = ?
      'test-company-id', // rfq_department_tasks ... AND company_id = ?
      'test-user-id',    // rfq_parallel_reviews WHERE assigned_to = ?
    ]);
  });

  it('full access user params are just [company_id]', () => {
    const user: RfqScopeUser = { id: 'admin-user', company_id: 'admin-company', access_type: 'admin' };
    const scope = getAuthorizedRfqScope(user);
    expect(scope.params).toEqual(['admin-company']);
  });

  it('filter params come AFTER scope params, BEFORE LIMIT/OFFSET', () => {
    const user: RfqScopeUser = { id: 'u1', company_id: 'c1', access_type: 'tool_engineering' };
    const { params } = buildScopedSelectQuery(
      user,
      'r.id',
      '',
      'AND r.status = ? AND r.priority = ?',
      ['reviewing', 'high'],
      'r.created_at DESC',
      10,
      20
    );

    // Expected order: [scope...5, filter...2, LIMIT, OFFSET]
    expect(params).toEqual([
      'c1', 'u1', 'u1', 'c1', 'u1',  // scope
      'reviewing', 'high',              // filter
      10, 20                            // pagination
    ]);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// REGRESSION: No "assigned_user_id" anywhere in scope output
// ═══════════════════════════════════════════════════════════════════════════════

describe('Regression: No "assigned_user_id" Column Reference', () => {
  const ALL_ACCESS_TYPES = [
    'admin', 'management', 'business_development', 'product_development',
    'customer_pricing', 'manufacturing_engineering', 'tool_engineering',
    'material', 'sourcing', 'read_only', 'quality', 'compound_development',
    'logistics', 'maintenance', 'rubber_compounding', 'some_future_dept',
  ];

  for (const accessType of ALL_ACCESS_TYPES) {
    it(`${accessType}: scope WHERE clause never contains "assigned_user_id"`, () => {
      const user: RfqScopeUser = { id: `user-${accessType}`, company_id: COMPANY_A, access_type: accessType };
      const scope = getAuthorizedRfqScope(user);
      expect(scope.whereClause).not.toContain('assigned_user_id');
    });

    it(`${accessType}: built COUNT SQL never contains "assigned_user_id"`, () => {
      const user: RfqScopeUser = { id: `user-${accessType}`, company_id: COMPANY_A, access_type: accessType };
      const { sql } = buildScopedCountQuery(user, "AND r.status = ?", ['open']);
      expect(sql).not.toContain('assigned_user_id');
    });

    it(`${accessType}: built SELECT SQL never contains "assigned_user_id"`, () => {
      const user: RfqScopeUser = { id: `user-${accessType}`, company_id: COMPANY_A, access_type: accessType };
      const { sql } = buildScopedSelectQuery(user, 'r.id', '', 'AND r.status = ?', ['open']);
      expect(sql).not.toContain('assigned_user_id');
    });
  }
});

// ═══════════════════════════════════════════════════════════════════════════════
// REGRESSION: No company_id in rfq_parallel_reviews across ALL query types
// ═══════════════════════════════════════════════════════════════════════════════

describe('Regression: No company_id in rfq_parallel_reviews Subquery', () => {
  const RESTRICTED_TYPES = [
    'manufacturing_engineering', 'tool_engineering', 'material',
    'sourcing', 'read_only', 'quality', 'compound_development',
  ];

  for (const accessType of RESTRICTED_TYPES) {
    const user: RfqScopeUser = { id: `u-${accessType}`, company_id: COMPANY_A, access_type: accessType };

    it(`${accessType}: COUNT query — no company_id in parallel_reviews subquery`, () => {
      const { sql } = buildScopedCountQuery(user, "AND r.status = ?", ['reviewing']);
      const prMatch = sql.match(/SELECT rfq_id FROM rfq_parallel_reviews[^)]+/);
      expect(prMatch).not.toBeNull();
      expect(prMatch![0]).not.toContain('company_id');
    });

    it(`${accessType}: SELECT query — no company_id in parallel_reviews subquery`, () => {
      const { sql } = buildScopedSelectQuery(user, 'r.id', '', 'AND r.status = ?', ['reviewing']);
      const prMatch = sql.match(/SELECT rfq_id FROM rfq_parallel_reviews[^)]+/);
      expect(prMatch).not.toBeNull();
      expect(prMatch![0]).not.toContain('company_id');
    });

    it(`${accessType}: SUM query — no company_id in parallel_reviews subquery`, () => {
      const { sql } = buildScopedSumQuery(user, 'r.estimated_value', "AND r.status = ?", ['won']);
      const prMatch = sql.match(/SELECT rfq_id FROM rfq_parallel_reviews[^)]+/);
      expect(prMatch).not.toBeNull();
      expect(prMatch![0]).not.toContain('company_id');
    });

    it(`${accessType}: AVG query — no company_id in parallel_reviews subquery`, () => {
      const { sql } = buildScopedAvgQuery(user, "julianday('now') - julianday(r.created_at)", "AND r.status = ?", ['open']);
      const prMatch = sql.match(/SELECT rfq_id FROM rfq_parallel_reviews[^)]+/);
      expect(prMatch).not.toBeNull();
      expect(prMatch![0]).not.toContain('company_id');
    });
  }
});
