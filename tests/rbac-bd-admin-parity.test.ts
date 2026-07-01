import { describe, it, expect } from 'vitest';
import {
  can, permissions, isOwnerOrAdmin, isSuperAdmin,
  canCreateRfqWorkflow, canAdvanceStage, canCompleteParallelReview,
  ALL_RESOURCES, ALL_PERMISSIONS, type Resource, type Permission,
} from '../src/lib/rbac';
import { getUserTier } from '../src/lib/workspaces';

describe('Business Development === Admin (permission parity)', () => {
  it('has identical permission lists to Admin for EVERY resource', () => {
    for (const r of ALL_RESOURCES as Resource[]) {
      expect(permissions('business_development', r).sort())
        .toEqual(permissions('admin', r).sort());
    }
  });

  it('can() returns the same result as Admin for every resource × permission', () => {
    for (const r of ALL_RESOURCES as Resource[]) {
      for (const p of ALL_PERMISSIONS as Permission[]) {
        expect(can('business_development', r, p)).toBe(can('admin', r, p));
      }
    }
  });

  it('resolves the legacy BD role (sales) to the same permissions as Admin', () => {
    for (const r of ALL_RESOURCES as Resource[]) {
      for (const p of ALL_PERMISSIONS as Permission[]) {
        expect(can('sales', r, p)).toBe(can('admin', r, p));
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
    expect(canCreateRfqWorkflow('admin')).toBe(true);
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
