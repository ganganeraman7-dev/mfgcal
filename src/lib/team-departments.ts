/**
 * Team Department Loading Utility
 *
 * Provides a single interface for Team Management and Invitations to load
 * assignable departments/access types and validate them. Feature-flag aware:
 *
 *   - Flag OFF → returns hardcoded ASSIGNABLE_ACCESS_TYPES + ACCESS_TYPE_LABELS from rbac.ts
 *   - Flag ON  → returns dynamic roles from template-service.ts (company-configured departments)
 *
 * This eliminates duplicate feature-flag branching in team.astro and invitations.ts.
 */

import { ASSIGNABLE_ACCESS_TYPES, ACCESS_TYPE_LABELS, type AccessType } from './rbac';
import { useDynamicWorkflow, getAssignableRoles, isValidAccessType } from './workflow/template-service';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface AssignableRole {
  code: string;
  label: string;
}

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * Get the list of assignable roles/departments for a company.
 *
 * When dynamic workflow is enabled, loads from the company's active template.
 * Otherwise falls back to the hardcoded manufacturing list.
 */
export async function getTeamAssignableRoles(db: D1Database, companyId: string): Promise<AssignableRole[]> {
  const dynamic = await useDynamicWorkflow(db, companyId);

  if (dynamic) {
    return getAssignableRoles(db, companyId);
  }

  // Hardcoded fallback — existing manufacturing behavior
  return ASSIGNABLE_ACCESS_TYPES.map(at => ({
    code: at,
    label: ACCESS_TYPE_LABELS[at],
  }));
}

/**
 * Validate that an access_type is valid for assignment in a company.
 *
 * When dynamic workflow is enabled, validates against template departments.
 * Otherwise validates against the hardcoded ASSIGNABLE_ACCESS_TYPES list.
 */
export async function validateTeamAccessType(db: D1Database, companyId: string, accessType: string): Promise<boolean> {
  const dynamic = await useDynamicWorkflow(db, companyId);

  if (dynamic) {
    return isValidAccessType(db, companyId, accessType);
  }

  // Hardcoded fallback
  return ASSIGNABLE_ACCESS_TYPES.includes(accessType as AccessType);
}

/**
 * Get the display label for an access type.
 *
 * When dynamic workflow is enabled, looks up the department name from template.
 * Otherwise uses the hardcoded ACCESS_TYPE_LABELS map.
 */
export async function getAccessTypeLabel(db: D1Database, companyId: string, accessType: string): Promise<string> {
  const roles = await getTeamAssignableRoles(db, companyId);
  const match = roles.find(r => r.code === accessType);
  if (match) return match.label;

  // Fallback: check hardcoded labels, then format the code
  if (ACCESS_TYPE_LABELS[accessType as AccessType]) {
    return ACCESS_TYPE_LABELS[accessType as AccessType];
  }

  // Last resort: convert code to title case
  return accessType.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
}

/**
 * Build a labels map (code → display name) for all assignable roles.
 * Used for rendering display labels in member tables and invitation lists.
 */
export async function getAccessTypeLabelsMap(db: D1Database, companyId: string): Promise<Record<string, string>> {
  const roles = await getTeamAssignableRoles(db, companyId);
  const map: Record<string, string> = {};
  for (const r of roles) {
    map[r.code] = r.label;
  }
  return map;
}
