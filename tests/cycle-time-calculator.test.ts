/**
 * Cycle Time Calculator — Comprehensive Test Suite
 * 
 * Tests cover:
 * - Unit conversion (toSeconds, fromSeconds)
 * - Mode A: Calculate Cycle Time (including Machine CT vs Part CT distinction)
 * - Mode B: Production Output (gross, effective, good)
 * - Mode C: Capacity & Takt Time (surplus, deficit, balance)
 * - Validation (all three modes)
 * - Edge cases (large numbers, decimals, boundaries)
 * - Calculator registry integration
 */

import { describe, it, expect } from 'vitest';
import {
  toSeconds,
  fromSeconds,
  validateModeA,
  validateModeB,
  validateModeC,
  calculateModeA,
  calculateModeB,
  calculateModeC,
  formatNumber,
  formatTime,
} from '../src/lib/cycle-time';

// ─── Unit Conversion ───

describe('Unit Conversion: toSeconds', () => {
  it('passes seconds through unchanged', () => {
    expect(toSeconds(30, 'seconds')).toBe(30);
  });

  it('converts minutes to seconds', () => {
    expect(toSeconds(2, 'minutes')).toBe(120);
  });

  it('converts hours to seconds', () => {
    expect(toSeconds(1, 'hours')).toBe(3600);
  });

  it('handles fractional minutes', () => {
    expect(toSeconds(0.5, 'minutes')).toBe(30);
  });

  it('handles fractional hours', () => {
    expect(toSeconds(0.25, 'hours')).toBe(900);
  });
});

describe('Unit Conversion: fromSeconds', () => {
  it('returns seconds unchanged', () => {
    expect(fromSeconds(90, 'seconds')).toBe(90);
  });

  it('converts seconds to minutes', () => {
    expect(fromSeconds(120, 'minutes')).toBe(2);
  });

  it('converts seconds to hours', () => {
    expect(fromSeconds(3600, 'hours')).toBe(1);
  });

  it('handles fractional result', () => {
    expect(fromSeconds(90, 'minutes')).toBe(1.5);
  });
});

// ─── Mode A: Calculate Cycle Time ───

describe('Mode A: Calculate Cycle Time', () => {
  it('calculates basic cycle time (single part per cycle)', () => {
    // 3600 seconds total, 300 parts, 1 per cycle
    const r = calculateModeA({ totalProductionTime_s: 3600, totalPartsProduced: 300, partsPerCycle: 1 });
    expect(r.machineCycleTime_s).toBe(12);
    expect(r.partCycleTime_s).toBe(12);
    expect(r.partsPerMinute).toBe(5);
    expect(r.partsPerHour).toBe(300);
  });

  it('machine cycle time equals part cycle time when parts per cycle = 1', () => {
    const r = calculateModeA({ totalProductionTime_s: 600, totalPartsProduced: 50, partsPerCycle: 1 });
    expect(r.machineCycleTime_s).toBe(r.partCycleTime_s);
  });

  it('distinguishes machine cycle time from part cycle time (parts per cycle > 1)', () => {
    // 3600 sec, 480 parts, 4 per cycle → 120 cycles → 30 sec/cycle machine, 7.5 sec/part
    const r = calculateModeA({ totalProductionTime_s: 3600, totalPartsProduced: 480, partsPerCycle: 4 });
    expect(r.machineCycleTime_s).toBe(30);
    expect(r.partCycleTime_s).toBe(7.5);
    expect(r.partsPerMinute).toBe(8);
    expect(r.partsPerHour).toBe(480);
  });

  it('machine cycle time is always >= part cycle time', () => {
    const r = calculateModeA({ totalProductionTime_s: 1800, totalPartsProduced: 600, partsPerCycle: 3 });
    expect(r.machineCycleTime_s).toBeGreaterThanOrEqual(r.partCycleTime_s);
  });

  it('parts per hour uses part cycle time (not machine cycle time)', () => {
    // 30 sec machine cycle, 4 parts/cycle → 7.5 sec/part → 480 parts/hr
    const r = calculateModeA({ totalProductionTime_s: 3600, totalPartsProduced: 480, partsPerCycle: 4 });
    expect(r.partsPerHour).toBe(3600 / r.partCycleTime_s);
    expect(r.partsPerHour).not.toBe(3600 / r.machineCycleTime_s); // Would be 120 if using machine CT
  });

  it('handles time input normalized from minutes', () => {
    // 60 minutes = 3600 seconds
    const totalTime_s = toSeconds(60, 'minutes');
    const r = calculateModeA({ totalProductionTime_s: totalTime_s, totalPartsProduced: 300, partsPerCycle: 1 });
    expect(r.machineCycleTime_s).toBe(12);
  });

  it('handles time input normalized from hours', () => {
    const totalTime_s = toSeconds(2, 'hours');
    const r = calculateModeA({ totalProductionTime_s: totalTime_s, totalPartsProduced: 600, partsPerCycle: 2 });
    // 600 parts / 2 per cycle = 300 cycles, 7200s / 300 = 24 sec machine cycle
    expect(r.machineCycleTime_s).toBe(24);
    expect(r.partCycleTime_s).toBe(12);
  });

  it('calculates correct parts per minute', () => {
    const r = calculateModeA({ totalProductionTime_s: 600, totalPartsProduced: 100, partsPerCycle: 1 });
    // 6 sec/part → 10 parts/min
    expect(r.partsPerMinute).toBe(10);
  });
});

// ─── Mode B: Production Output ───

describe('Mode B: Calculate Production Output', () => {
  it('calculates cycles per hour', () => {
    const r = calculateModeB({ machineCycleTime_s: 12, partsPerCycle: 1, efficiency: 100, plannedProductionTime_h: 8, scrapRate: 0 });
    expect(r.cyclesPerHour).toBe(300);
  });

  it('calculates gross parts per hour with parts per cycle', () => {
    const r = calculateModeB({ machineCycleTime_s: 12, partsPerCycle: 2, efficiency: 100, plannedProductionTime_h: 8, scrapRate: 0 });
    expect(r.grossPartsPerHour).toBe(600);
  });

  it('applies efficiency to get effective parts per hour', () => {
    const r = calculateModeB({ machineCycleTime_s: 12, partsPerCycle: 1, efficiency: 85, plannedProductionTime_h: 8, scrapRate: 0 });
    expect(r.effectivePartsPerHour).toBe(255);
  });

  it('applies scrap rate to get good parts per hour', () => {
    const r = calculateModeB({ machineCycleTime_s: 12, partsPerCycle: 1, efficiency: 85, plannedProductionTime_h: 8, scrapRate: 2 });
    expect(r.goodPartsPerHour).toBeCloseTo(249.9, 1);
  });

  it('calculates shift output correctly', () => {
    const r = calculateModeB({ machineCycleTime_s: 12, partsPerCycle: 2, efficiency: 85, plannedProductionTime_h: 8, scrapRate: 2 });
    expect(r.grossShiftOutput).toBe(4800); // 600 × 8
    expect(r.goodShiftOutput).toBeCloseTo(r.goodPartsPerHour * 8, 1);
  });

  it('100% efficiency and 0% scrap means all outputs equal theoretical', () => {
    const r = calculateModeB({ machineCycleTime_s: 10, partsPerCycle: 1, efficiency: 100, plannedProductionTime_h: 1, scrapRate: 0 });
    expect(r.grossPartsPerHour).toBe(360);
    expect(r.effectivePartsPerHour).toBe(360);
    expect(r.goodPartsPerHour).toBe(360);
  });

  it('combined efficiency and scrap reduces output correctly', () => {
    // 12 sec, 2 ppc, 85% eff, 8h, 2% scrap
    const r = calculateModeB({ machineCycleTime_s: 12, partsPerCycle: 2, efficiency: 85, plannedProductionTime_h: 8, scrapRate: 2 });
    const expected = 600 * 0.85 * 0.98;
    expect(r.goodPartsPerHour).toBeCloseTo(expected, 1);
  });

  it('handles cycle time in minutes (normalized to seconds)', () => {
    const ct_s = toSeconds(0.5, 'minutes'); // 30 seconds
    const r = calculateModeB({ machineCycleTime_s: ct_s, partsPerCycle: 4, efficiency: 80, plannedProductionTime_h: 8, scrapRate: 5 });
    expect(r.cyclesPerHour).toBe(120);
    expect(r.grossPartsPerHour).toBe(480);
    expect(r.goodPartsPerHour).toBeCloseTo(480 * 0.80 * 0.95, 1);
  });
});

// ─── Mode C: Capacity & Takt Time ───

describe('Mode C: Capacity & Takt Time', () => {
  it('calculates takt time correctly', () => {
    // 8 hours, 3200 parts demand
    const r = calculateModeC({ customerDemand: 3200, availableProductionTime_h: 8, machineCycleTime_s: 12, partsPerCycle: 1, efficiency: 100, scrapRate: 0 });
    expect(r.taktTime_s).toBe(9); // 28800 / 3200
  });

  it('calculates required parts per hour', () => {
    const r = calculateModeC({ customerDemand: 3200, availableProductionTime_h: 8, machineCycleTime_s: 12, partsPerCycle: 1, efficiency: 100, scrapRate: 0 });
    expect(r.requiredPartsPerHour).toBe(400);
  });

  it('detects capacity surplus (demand < capacity)', () => {
    // 300 parts/hr good output, need 200 parts/hr
    const r = calculateModeC({ customerDemand: 1600, availableProductionTime_h: 8, machineCycleTime_s: 12, partsPerCycle: 1, efficiency: 100, scrapRate: 0 });
    expect(r.status).toBe('available');
    expect(r.capacityDelta).toBeGreaterThan(0);
  });

  it('detects capacity gap (demand > capacity)', () => {
    // Need 500 parts/hr, can only make 300
    const r = calculateModeC({ customerDemand: 4000, availableProductionTime_h: 8, machineCycleTime_s: 12, partsPerCycle: 1, efficiency: 100, scrapRate: 0 });
    expect(r.status).toBe('gap');
    expect(r.capacityDelta).toBeLessThan(0);
  });

  it('detects exact balance (demand = capacity)', () => {
    // 300 parts/hr × 8h = 2400 demand at exactly capacity
    const r = calculateModeC({ customerDemand: 2400, availableProductionTime_h: 8, machineCycleTime_s: 12, partsPerCycle: 1, efficiency: 100, scrapRate: 0 });
    expect(r.status).toBe('available');
    expect(r.capacityDelta).toBe(0);
    expect(r.capacityUtilization).toBe(100);
  });

  it('calculates capacity utilization percentage', () => {
    // Need 200/hr, can do 300/hr → 66.7% utilization
    const r = calculateModeC({ customerDemand: 1600, availableProductionTime_h: 8, machineCycleTime_s: 12, partsPerCycle: 1, efficiency: 100, scrapRate: 0 });
    expect(r.capacityUtilization).toBeCloseTo(66.67, 1);
  });

  it('accounts for efficiency and scrap in capacity assessment', () => {
    // Theoretical 300/hr, 85% eff → 255, 3% scrap → 247.35 good/hr
    // Demand 2000 in 8h = 250/hr → gap
    const r = calculateModeC({ customerDemand: 2000, availableProductionTime_h: 8, machineCycleTime_s: 12, partsPerCycle: 1, efficiency: 85, scrapRate: 3 });
    expect(r.goodPartsPerHour).toBeCloseTo(247.35, 1);
    expect(r.requiredPartsPerHour).toBe(250);
    expect(r.status).toBe('gap');
  });

  it('parts per cycle affects capacity calculation', () => {
    // 30 sec machine cycle, 4 ppc → 480 gross/hr → with 90% eff, 2% scrap → 423.36 good/hr
    const r = calculateModeC({ customerDemand: 3000, availableProductionTime_h: 8, machineCycleTime_s: 30, partsPerCycle: 4, efficiency: 90, scrapRate: 2 });
    expect(r.goodPartsPerHour).toBeCloseTo(423.36, 1);
    expect(r.requiredPartsPerHour).toBe(375);
    expect(r.status).toBe('available');
  });

  it('handles time input normalized from hours', () => {
    const availTime_h = toSeconds(480, 'minutes') / 3600; // 8 hours
    const r = calculateModeC({ customerDemand: 2400, availableProductionTime_h: availTime_h, machineCycleTime_s: 12, partsPerCycle: 1, efficiency: 100, scrapRate: 0 });
    expect(r.taktTime_s).toBe(12);
    expect(r.status).toBe('available');
  });
});

// ─── Validation ───

describe('Validation: Mode A', () => {
  it('rejects zero production time', () => {
    const err = validateModeA({ totalProductionTime: 0, totalPartsProduced: 100, partsPerCycle: 1 });
    expect(err).not.toBeNull();
    expect(err!.field).toBe('totalProductionTime');
  });

  it('rejects negative production time', () => {
    const err = validateModeA({ totalProductionTime: -10, totalPartsProduced: 100, partsPerCycle: 1 });
    expect(err).not.toBeNull();
  });

  it('rejects zero parts produced', () => {
    const err = validateModeA({ totalProductionTime: 3600, totalPartsProduced: 0, partsPerCycle: 1 });
    expect(err).not.toBeNull();
    expect(err!.field).toBe('totalPartsProduced');
  });

  it('rejects parts per cycle < 1', () => {
    const err = validateModeA({ totalProductionTime: 3600, totalPartsProduced: 100, partsPerCycle: 0 });
    expect(err).not.toBeNull();
    expect(err!.field).toBe('partsPerCycle');
  });

  it('accepts valid inputs', () => {
    const err = validateModeA({ totalProductionTime: 3600, totalPartsProduced: 100, partsPerCycle: 2 });
    expect(err).toBeNull();
  });
});

describe('Validation: Mode B', () => {
  it('rejects zero cycle time', () => {
    const err = validateModeB({ machineCycleTime: 0, partsPerCycle: 1, efficiency: 85, plannedProductionTime: 8, scrapRate: 2 });
    expect(err).not.toBeNull();
    expect(err!.field).toBe('machineCycleTime');
  });

  it('rejects efficiency > 100', () => {
    const err = validateModeB({ machineCycleTime: 12, partsPerCycle: 1, efficiency: 105, plannedProductionTime: 8, scrapRate: 2 });
    expect(err).not.toBeNull();
    expect(err!.field).toBe('efficiency');
  });

  it('rejects efficiency = 0', () => {
    const err = validateModeB({ machineCycleTime: 12, partsPerCycle: 1, efficiency: 0, plannedProductionTime: 8, scrapRate: 2 });
    expect(err).not.toBeNull();
  });

  it('rejects scrap rate >= 100', () => {
    const err = validateModeB({ machineCycleTime: 12, partsPerCycle: 1, efficiency: 85, plannedProductionTime: 8, scrapRate: 100 });
    expect(err).not.toBeNull();
    expect(err!.field).toBe('scrapRate');
  });

  it('rejects negative scrap rate', () => {
    const err = validateModeB({ machineCycleTime: 12, partsPerCycle: 1, efficiency: 85, plannedProductionTime: 8, scrapRate: -5 });
    expect(err).not.toBeNull();
  });

  it('accepts 0% scrap rate', () => {
    const err = validateModeB({ machineCycleTime: 12, partsPerCycle: 1, efficiency: 85, plannedProductionTime: 8, scrapRate: 0 });
    expect(err).toBeNull();
  });

  it('accepts valid inputs', () => {
    const err = validateModeB({ machineCycleTime: 12, partsPerCycle: 2, efficiency: 85, plannedProductionTime: 8, scrapRate: 3 });
    expect(err).toBeNull();
  });
});

describe('Validation: Mode C', () => {
  it('rejects zero customer demand', () => {
    const err = validateModeC({ customerDemand: 0, availableProductionTime: 8, machineCycleTime: 12, partsPerCycle: 1, efficiency: 85, scrapRate: 2 });
    expect(err).not.toBeNull();
    expect(err!.field).toBe('customerDemand');
  });

  it('rejects zero available time', () => {
    const err = validateModeC({ customerDemand: 1000, availableProductionTime: 0, machineCycleTime: 12, partsPerCycle: 1, efficiency: 85, scrapRate: 2 });
    expect(err).not.toBeNull();
    expect(err!.field).toBe('availableProductionTime');
  });

  it('rejects negative values', () => {
    const err = validateModeC({ customerDemand: -100, availableProductionTime: 8, machineCycleTime: 12, partsPerCycle: 1, efficiency: 85, scrapRate: 2 });
    expect(err).not.toBeNull();
  });

  it('accepts valid inputs', () => {
    const err = validateModeC({ customerDemand: 3200, availableProductionTime: 8, machineCycleTime: 12, partsPerCycle: 2, efficiency: 90, scrapRate: 3 });
    expect(err).toBeNull();
  });
});

// ─── Edge Cases ───

describe('Edge Cases', () => {
  it('handles large production quantities without overflow', () => {
    const r = calculateModeA({ totalProductionTime_s: 86400, totalPartsProduced: 100000, partsPerCycle: 10 });
    expect(r.machineCycleTime_s).toBeCloseTo(8.64, 2);
    expect(r.partCycleTime_s).toBeCloseTo(0.864, 3);
    expect(isFinite(r.partsPerHour)).toBe(true);
    expect(r.partsPerHour).toBeGreaterThan(0);
  });

  it('handles very short cycle times (fractional seconds)', () => {
    const r = calculateModeB({ machineCycleTime_s: 0.5, partsPerCycle: 1, efficiency: 100, plannedProductionTime_h: 1, scrapRate: 0 });
    expect(r.cyclesPerHour).toBe(7200);
    expect(r.grossPartsPerHour).toBe(7200);
  });

  it('handles decimal parts per cycle (for testing robustness)', () => {
    // Parts per cycle should be integer in UI, but engine handles decimals gracefully
    const r = calculateModeA({ totalProductionTime_s: 3600, totalPartsProduced: 450, partsPerCycle: 1.5 });
    expect(isFinite(r.machineCycleTime_s)).toBe(true);
    expect(r.machineCycleTime_s).toBeGreaterThan(0);
  });

  it('handles very high efficiency (99.9%)', () => {
    const r = calculateModeB({ machineCycleTime_s: 10, partsPerCycle: 1, efficiency: 99.9, plannedProductionTime_h: 8, scrapRate: 0.1 });
    expect(r.goodPartsPerHour).toBeCloseTo(360 * 0.999 * 0.999, 1);
  });

  it('capacity utilization can exceed 100% when demand exceeds capacity', () => {
    const r = calculateModeC({ customerDemand: 5000, availableProductionTime_h: 8, machineCycleTime_s: 12, partsPerCycle: 1, efficiency: 85, scrapRate: 3 });
    expect(r.capacityUtilization).toBeGreaterThan(100);
  });
});

// ─── Formatting ───

describe('Formatting Utilities', () => {
  it('formatNumber handles large values', () => {
    expect(formatNumber(15000)).toBe('15,000');
  });

  it('formatNumber handles medium values', () => {
    expect(formatNumber(150.456)).toBe('150.5');
  });

  it('formatNumber handles small values', () => {
    expect(formatNumber(7.5)).toBe('7.50');
  });

  it('formatTime shows seconds for small values', () => {
    expect(formatTime(12)).toContain('sec');
  });

  it('formatTime shows minutes for medium values', () => {
    expect(formatTime(90)).toContain('min');
  });

  it('formatTime shows hours for large values', () => {
    expect(formatTime(7200)).toContain('hour');
  });
});

// ─── Machine CT vs Part CT Explicit Distinction Tests ───

describe('Key Distinction: Machine Cycle Time vs Part Cycle Time', () => {
  it('single part per cycle: machine CT = part CT', () => {
    const r = calculateModeA({ totalProductionTime_s: 3600, totalPartsProduced: 120, partsPerCycle: 1 });
    expect(r.machineCycleTime_s).toBe(30);
    expect(r.partCycleTime_s).toBe(30);
  });

  it('2 parts per cycle: part CT = machine CT / 2', () => {
    const r = calculateModeA({ totalProductionTime_s: 3600, totalPartsProduced: 240, partsPerCycle: 2 });
    expect(r.machineCycleTime_s).toBe(30); // 3600 / (240/2) = 3600/120
    expect(r.partCycleTime_s).toBe(15);    // 30 / 2
  });

  it('4 parts per cycle: part CT = machine CT / 4', () => {
    const r = calculateModeA({ totalProductionTime_s: 3600, totalPartsProduced: 480, partsPerCycle: 4 });
    expect(r.machineCycleTime_s).toBe(30); // 3600 / (480/4) = 3600/120
    expect(r.partCycleTime_s).toBe(7.5);   // 30 / 4
  });

  it('production rate is based on part cycle time', () => {
    const r = calculateModeA({ totalProductionTime_s: 3600, totalPartsProduced: 480, partsPerCycle: 4 });
    // parts/hr should be 480 (matching the actual throughput)
    expect(r.partsPerHour).toBe(480);
    // NOT 120 (which would be cycles/hr = 3600/30)
  });

  it('Mode B: parts per cycle multiplies output correctly', () => {
    const single = calculateModeB({ machineCycleTime_s: 30, partsPerCycle: 1, efficiency: 100, plannedProductionTime_h: 1, scrapRate: 0 });
    const multi = calculateModeB({ machineCycleTime_s: 30, partsPerCycle: 4, efficiency: 100, plannedProductionTime_h: 1, scrapRate: 0 });
    expect(multi.grossPartsPerHour).toBe(single.grossPartsPerHour * 4);
  });

  it('Mode C: parts per cycle affects capacity assessment', () => {
    // With 1 ppc: 120 parts/hr. With 4 ppc: 480 parts/hr. Demand = 300/hr
    const single = calculateModeC({ customerDemand: 2400, availableProductionTime_h: 8, machineCycleTime_s: 30, partsPerCycle: 1, efficiency: 100, scrapRate: 0 });
    const multi = calculateModeC({ customerDemand: 2400, availableProductionTime_h: 8, machineCycleTime_s: 30, partsPerCycle: 4, efficiency: 100, scrapRate: 0 });
    expect(single.status).toBe('gap');      // 120/hr < 300/hr needed
    expect(multi.status).toBe('available'); // 480/hr > 300/hr needed
  });
});

// ─── Calculator Registry ───

describe('Calculator Registry Integration', () => {
  it('cycle-time-calculator is registered in the calculator list', async () => {
    const { calculators, categories } = await import('../src/lib/calculators');
    const ct = calculators.find(c => c.href === '/cycle-time-calculator/');
    expect(ct).toBeDefined();
    expect(ct!.name).toBe('Cycle Time Calculator');
    expect(ct!.category).toBe('Manufacturing');
  });

  it('Manufacturing category exists in categories array', async () => {
    const { categories } = await import('../src/lib/calculators');
    expect(categories).toContain('Manufacturing');
  });
});
