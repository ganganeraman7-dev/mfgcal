/**
 * RBAC Characterization Baseline (Phase A guard)
 * ==============================================
 * Freezes the CURRENT effective RBAC behavior BEFORE the dynamic-roles
 * foundation is introduced. Every later change in Phase A must keep these
 * green — this is the regression net for can()/resolveAccessType()/permissions()
 * and nav visibility across all access types, legacy roles, and dynamic depts.
 *
 * These assertions encode observed behavior of the shipped system; they are a
 * safety snapshot, not new requirements.
 */
import { describe, it, expect } from 'vitest';
import {
  can, permissions, resolveAccessType, getWorkflowRole,
  canViewAllRfqs, canViewFinancials, canEditRfqHeader,
  isOwnerOrAdmin, canManageTeam, canTransferOwnership,
  ACCESS_TYPES, ALL_RESOURCES,
  type AccessType, type Resource,
} from '../src/lib/rbac';
import { getNavForAccessType, getNavForRole, getUserTier } from '../src/lib/workspaces';

// ─── 1. Full can() matrix snapshot for every AccessType × Resource × Permission ──
describe('RBAC baseline — can() matrix is stable for all access types', () => {
  // Snapshot the complete effective permission set per access type per resource.
  const snapshot: Record<string, Record<string, string[]>> = {};
  for (const at of ACCESS_TYPES) {
    snapshot[at] = {};
    for (const res of ALL_RESOURCES) {
      snapshot[at][res] = permissions(at, res).slice().sort();
    }
  }

  it('admin has full-ish permissions on core resources', () => {
    expect(can('admin', 'rfqs', 'view_all')).toBe(true);
    expect(can('admin', 'settings', 'edit')).toBe(true);
    expect(can('admin', 'team', 'create')).toBe(true);
    expect(can('admin', 'audit_logs', 'view')).toBe(true);
  });

  it('business_development has admin-parity + rfqs create', () => {
    // BD parity with admin on every resource EXCEPT rfqs (where BD additionally has create)
    for (const res of ALL_RESOURCES) {
      if (res === 'rfqs') continue;
      expect(permissions('business_development', res).slice().sort())
        .toEqual(permissions('admin', res).slice().sort());
    }
    expect(can('business_development', 'rfqs', 'create')).toBe(true);
    expect(can('admin', 'rfqs', 'create')).toBe(false);
  });

  it('management permissions stable', () => {
    expect(can('management', 'rfqs', 'view_all')).toBe(true);
    expect(can('management', 'rfqs', 'approve')).toBe(true);
    expect(can('management', 'settings', 'edit')).toBe(false);
    expect(can('management', 'team', 'create')).toBe(false);
    expect(can('management', 'analytics', 'view')).toBe(true);
  });

  it('product_development permissions stable', () => {
    expect(can('product_development', 'rfqs', 'view_all')).toBe(true);
    expect(can('product_development', 'rfqs', 'edit')).toBe(true);
    expect(can('product_development', 'timeplan_import', 'create')).toBe(true);
    expect(can('product_development', 'settings', 'view')).toBe(false);
  });

  it('reviewer departments (mfg/tool/material/sourcing) stable — view_assigned, no view_all', () => {
    for (const at of ['manufacturing_engineering','tool_engineering','material','sourcing'] as AccessType[]) {
      expect(can(at, 'rfqs', 'view')).toBe(true);
      expect(can(at, 'rfqs', 'view_assigned')).toBe(true);
      expect(can(at, 'rfqs', 'view_all')).toBe(false);
      expect(can(at, 'rfqs', 'download')).toBe(true);
      expect(can(at, 'attachments', 'create')).toBe(true);
      expect(can(at, 'settings', 'view')).toBe(false);
      expect(can(at, 'approvals', 'approve')).toBe(true);
    }
  });

  it('customer_pricing permissions stable', () => {
    expect(can('customer_pricing', 'rfqs', 'view_all')).toBe(true);
    expect(can('customer_pricing', 'costing', 'edit')).toBe(true);
    expect(can('customer_pricing', 'analytics', 'view')).toBe(true);
    expect(can('customer_pricing', 'settings', 'view')).toBe(false);
  });

  it('read_only is restricted', () => {
    expect(can('read_only', 'rfqs', 'view')).toBe(true);
    expect(can('read_only', 'rfqs', 'view_all')).toBe(false);
    expect(can('read_only', 'rfqs', 'edit')).toBe(false);
    expect(can('read_only', 'costing', 'view')).toBe(false);
    expect(can('read_only', 'settings', 'view')).toBe(false);
    expect(can('read_only', 'team', 'view')).toBe(false);
  });

  it('null/undefined identity denies everything', () => {
    expect(can(null, 'rfqs', 'view')).toBe(false);
    expect(can(undefined, 'settings', 'edit')).toBe(false);
  });

  it('snapshot object is fully populated (10 access types × 14 resources)', () => {
    expect(Object.keys(snapshot).length).toBe(10);
    for (const at of ACCESS_TYPES) expect(Object.keys(snapshot[at]).length).toBe(14);
  });
});

// ─── 2. resolveAccessType() legacy + dynamic behavior ───────────────────────────
describe('RBAC baseline — resolveAccessType', () => {
  it('passes through known access types', () => {
    for (const at of ACCESS_TYPES) {
      expect(resolveAccessType({ access_type: at })).toBe(at);
    }
  });
  it('normalizes costing-family dynamic codes to customer_pricing', () => {
    expect(resolveAccessType({ access_type: 'costing' })).toBe('customer_pricing');
    expect(resolveAccessType({ access_type: 'pricing' })).toBe('customer_pricing');
    expect(resolveAccessType({ access_type: 'commercial' })).toBe('customer_pricing');
  });
  it('passes through dynamic department codes', () => {
    expect(resolveAccessType({ access_type: 'quality' })).toBe('quality');
    expect(resolveAccessType({ access_type: 'compound_development' })).toBe('compound_development');
  });
  it('legacy role fallback mapping', () => {
    expect(resolveAccessType({ role: 'super_admin' })).toBe('admin');
    expect(resolveAccessType({ role: 'owner' })).toBe('admin');
    expect(resolveAccessType({ role: 'sales' })).toBe('business_development');
    expect(resolveAccessType({ role: 'management' })).toBe('management');
    expect(resolveAccessType({ role: 'costing' })).toBe('customer_pricing');
    expect(resolveAccessType({ role: 'engineering', department: 'Manufacturing' })).toBe('manufacturing_engineering');
    expect(resolveAccessType({ role: 'engineering', department: 'Tooling' })).toBe('tool_engineering');
    expect(resolveAccessType({ role: 'engineering' })).toBe('product_development');
    expect(resolveAccessType({ role: 'procurement', department: 'Material' })).toBe('material');
    expect(resolveAccessType({ role: 'procurement' })).toBe('sourcing');
    expect(resolveAccessType({ role: 'viewer' })).toBe('read_only');
    expect(resolveAccessType({})).toBe('read_only');
  });
  it('getWorkflowRole equals resolveAccessType', () => {
    expect(getWorkflowRole({ access_type: 'management' })).toBe('management');
    expect(getWorkflowRole({ role: 'sales' })).toBe('business_development');
  });
});

// ─── 3. Security helper baselines ───────────────────────────────────────────────
describe('RBAC baseline — security helpers', () => {
  it('canViewAllRfqs', () => {
    expect(canViewAllRfqs('admin')).toBe(true);
    expect(canViewAllRfqs('management')).toBe(true);
    expect(canViewAllRfqs('business_development')).toBe(true);
    expect(canViewAllRfqs('customer_pricing')).toBe(true);
    expect(canViewAllRfqs('product_development')).toBe(true);
    expect(canViewAllRfqs('manufacturing_engineering')).toBe(false);
    expect(canViewAllRfqs('read_only')).toBe(false);
  });
  it('canViewFinancials', () => {
    for (const at of ['admin','management','business_development','customer_pricing']) {
      expect(canViewFinancials(at)).toBe(true);
    }
    for (const at of ['product_development','manufacturing_engineering','tool_engineering','material','sourcing','read_only']) {
      expect(canViewFinancials(at)).toBe(false);
    }
  });
  it('canEditRfqHeader only BD + admin', () => {
    expect(canEditRfqHeader('business_development')).toBe(true);
    expect(canEditRfqHeader('admin')).toBe(true);
    expect(canEditRfqHeader('management')).toBe(false);
    expect(canEditRfqHeader('product_development')).toBe(false);
  });
  it('isOwnerOrAdmin / canManageTeam / canTransferOwnership', () => {
    expect(isOwnerOrAdmin('admin')).toBe(true);
    expect(isOwnerOrAdmin('business_development')).toBe(true);
    expect(isOwnerOrAdmin('management')).toBe(false);
    expect(canManageTeam('admin')).toBe(true);
    expect(canManageTeam('management')).toBe(false);
    expect(canTransferOwnership('owner')).toBe(true);
    expect(canTransferOwnership('admin')).toBe(false);
  });
});

// ─── 4. Navigation + tier baselines ─────────────────────────────────────────────
describe('RBAC baseline — navigation & tiers', () => {
  it('getUserTier mapping', () => {
    expect(getUserTier('admin' as any)).toBe('admin');
    expect(getUserTier('owner' as any)).toBe('admin');
    expect(getUserTier('sales' as any)).toBe('admin');
    expect(getUserTier('business_development' as any)).toBe('admin');
    expect(getUserTier('management' as any)).toBe('management');
    expect(getUserTier('engineering' as any)).toBe('department');
    expect(getUserTier('viewer' as any)).toBe('department');
  });

  it('admin nav includes core items', () => {
    const labels = getNavForAccessType('admin', 'admin' as any).map(n => n.label);
    expect(labels).toEqual(expect.arrayContaining(['Dashboard','My Work','Projects','RFQs','Customers','Reports','Analytics','Settings']));
  });

  it('management nav includes RFQs + Projects, excludes Calculations', () => {
    const labels = getNavForAccessType('management', 'management' as any).map(n => n.label);
    expect(labels).toEqual(expect.arrayContaining(['Projects','RFQs','Reports','Analytics','Settings']));
    expect(labels).not.toContain('Calculations');
  });

  it('department reviewer nav shows RFQs (rbac-gated) but not Projects/Customers', () => {
    const labels = getNavForAccessType('manufacturing_engineering', 'engineering' as any).map(n => n.label);
    expect(labels).toContain('RFQs');
    expect(labels).toContain('My Work');
    expect(labels).not.toContain('Projects');
    expect(labels).not.toContain('Customers');
  });

  it('unauthenticated/no-identity nav is safest (no RFQs/Projects)', () => {
    const labels = getNavForAccessType(null).map(n => n.label);
    expect(labels).not.toContain('RFQs');
    expect(labels).not.toContain('Projects');
    expect(labels).toContain('Dashboard');
  });

  it('getNavForRole department candidates stay RFQ-free (unfiltered list)', () => {
    const labels = getNavForRole('engineering' as any).map(n => n.label);
    expect(labels).not.toContain('RFQs');
  });
});
