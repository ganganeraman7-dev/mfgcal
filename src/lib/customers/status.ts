/**
 * Centralized Customer Status Calculator
 * 
 * SINGLE SOURCE OF TRUTH for customer dormancy/activity status.
 * All pages MUST use this module. No duplicate logic allowed.
 * 
 * Business Rule:
 *   Active:  0–89 days since last RFQ
 *   Cooling: 90–179 days since last RFQ
 *   Dormant: 180+ days since last RFQ
 */

export type CustomerStatus = 'active' | 'cooling' | 'dormant';
export type RiskLevel = 'low' | 'medium' | 'high';

export interface CustomerStatusResult {
  status: CustomerStatus;
  daysSinceLastRFQ: number;
  riskLevel: RiskLevel;
  color: string;
  label: string;
}

const THRESHOLDS = { COOLING: 90, DORMANT: 180 } as const;

export function calculateCustomerStatus(lastRFQDate: string | Date | null): CustomerStatusResult {
  const days = lastRFQDate
    ? Math.max(0, Math.floor((Date.now() - new Date(lastRFQDate).getTime()) / 86400000))
    : 999;
  return getStatusFromDays(days);
}

export function getStatusFromDays(days: number): CustomerStatusResult {
  if (days < THRESHOLDS.COOLING) {
    return { status: 'active', daysSinceLastRFQ: days, riskLevel: 'low', color: 'success', label: 'Active' };
  }
  if (days < THRESHOLDS.DORMANT) {
    return { status: 'cooling', daysSinceLastRFQ: days, riskLevel: 'medium', color: 'warning', label: 'Cooling' };
  }
  return { status: 'dormant', daysSinceLastRFQ: days, riskLevel: 'high', color: 'danger', label: 'Dormant' };
}

export { THRESHOLDS };
