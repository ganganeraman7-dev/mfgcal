import { describe, it, expect } from 'vitest';
import {
  can, permissions, isOwnerOrAdmin, isSuperAdmin,
  canCreateRfqWorkflow, canAdvanceStage, canCompleteParallelReview,
  ALL_RESOURCES, ALL_PERMISSIONS, type Resource, type Permission,
} from '../src/lib/rbac';
import { getUserTier } from '../src/lib/workspaces';

describe('Business Development === Admin (permission parity)', () => {
  it('has identical permission lists to Admin for every resource EXCEPT rfqs.create', () => {
    for (const r of ALL_RESOURCES as Resource[]) {
      if (r === 'rfqs') {
        // BD has 'create' on rfqs; Admin does not (BD owns RFQ creation)
        const bdPerms = permissions('business_development', r).sort();
        const adminPerms = permissions('admin', r).sort();
        expect(bdPerms).toContain('create');
        expect(adminPerms).not.toContain('create');
        // Everything else should match
        expect(bdPerms.filter((p: string) => p !== 'create')).toEqual(adminPerms.filter((p: string) => p !== 'create'));
      } else {
        expect(permissions('business_development', r).sort())
          .toEqual(permissions('admin', r).sort());
      }
    }
  });

  it('can() returns the same result as Admin for every resource × permission EXCEPT rfqs.create', () => {
    for (const r of ALL_RESOURCES as Resource[]) {
      for (const p of ALL_PERMISSIONS as Permission[]) {
        if (r === 'rfqs' && p === 'create') {
          expect(can('business_development', r, p)).toBe(true);
          expect(can('admin', r, p)).toBe(false);
        } else {
          expect(can('business_development', r, p)).toBe(can('admin', r, p));
        }
      }
    }
  });

  it('resolves the legacy BD role (sales) to the same permissions as BD', () => {
    for (const r of ALL_RESOURCES as Resource[]) {
      for (const p of ALL_PERMISSIONS as Permission[]) {
        expect(can('sales', r, p)).toBe(can('business_development', r, p));
      }
    }
  });

  it('grants BD the admin-level gate helpers (incl. legacy sales role)', () => {
    expect(isOwnerOrAdmin('business_development')).toBe(true);
    expect(isOwnerOrAdmin('sales')).toBe(true);
    expect(isSuperAdmin('business_development')).toBe(true);
    expect(isSuperAdmin('sales')).toBe(true);
  });

  it('puts BD in the admin navigation/route tier (same as Admin)', () => {
    expect(getUserTier('sales' as any)).toBe('admin');
    expect(getUserTier('business_development' as any)).toBe('admin');
    expect(getUserTier('admin' as any)).toBe('admin');
  });

  it('lets BD create RFQs, advance any stage, and complete any review (like Admin)', () => {
    expect(canCreateRfqWorkflow('business_development')).toBe(true);
    expect(canCreateRfqWorkflow('admin')).toBe(false);
    // Any stage transition allowed for both
    expect(canAdvanceStage('business_development', 'costing', 'quote_ready')).toBe(true);
    expect(canAdvanceStage('business_development', 'management_review', 'quote_ready')).toBe(true);
    expect(canCompleteParallelReview('business_development', 'manufacturing_engineering')).toBe(true);
  });

  it('does NOT silently grant other departments admin permissions', () => {
    // Guard against the parity derivation leaking to unrelated roles.
    expect(can('product_development', 'settings', 'edit')).toBe(false);
    expect(can('customer_pricing', 'team', 'create')).toBe(false);
  });
});
