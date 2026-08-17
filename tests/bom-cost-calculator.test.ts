/**
 * BOM Cost Calculator — Comprehensive Test Suite
 *
 * Tests cover:
 * - BOM basics (one component, multiple, zero-cost, quantity scaling, UOM)
 * - Scrap/yield (0%, 5%, 10%, near-100%, invalid values, yield equivalence)
 * - Labour (hours × rate, zero)
 * - Machine (hours × rate, zero)
 * - Outside processing (one, multiple)
 * - Tooling (one-time, amortized, invalid qty)
 * - Overhead (per-unit, percentage, different bases)
 * - Pricing (markup, margin, distinction, zero, near-100% margin)
 * - Production quantity (1, 10, 100, 1000, custom)
 * - Cost breakdown (percentages total ~100%, amounts reconcile)
 * - Numerical precision (no intermediate rounding, currency display)
 * - Validation (invalid quantities, prices, percentages, NaN, Infinity)
 * - Calculator registry integration
 * - Independent numerical verification (3 cases from spec)
 */

import { describe, it, expect } from 'vitest';
import {
  validateBOMCostInput,
  validateProductionQuantity,
  validateComponent,
  validateLabour,
  validateMachine,
  validateOutsideProcess,
  validateTooling,
  validateOverhead,
  validatePricing,
  calculateBOMCost,
  calculateAdjustedQuantity,
  calculateLineCost,
  calculateLabourCost,
  calculateMachineCost,
  calculateOutsideProcessingCost,
  calculateToolingCost,
  calculateOverheadCost,
  calculateSellingPrice,
  getEffectiveScrapPercent,
  formatCost,
  formatQuantity,
  formatPercent,
  SUPPORTED_UOMS,
  type BOMComponent,
  type BOMCostInput,
} from '../src/lib/bom-cost';

// ─── BOM Basics ───

describe('BOM Basics: Single Component', () => {
  it('calculates line cost for one component without scrap', () => {
    const result = calculateBOMCost({
      productionQuantity: 1,
      components: [{ name: 'Part A', quantityPerUnit: 2, uom: 'pcs', unitCost: 10, scrapYieldMode: 'scrap', scrapYieldPercent: 0 }],
    });
    expect(result.materialCostPerUnit).toBe(20);
    expect(result.totalCostPerUnit).toBe(20);
    expect(result.totalProductionCost).toBe(20);
  });

  it('calculates with kg UOM', () => {
    const result = calculateBOMCost({
      productionQuantity: 1,
      components: [{ name: 'Steel Sheet', quantityPerUnit: 2.5, uom: 'kg', unitCost: 75, scrapYieldMode: 'scrap', scrapYieldPercent: 0 }],
    });
    expect(result.materialCostPerUnit).toBe(187.5);
  });

  it('handles zero-cost component', () => {
    const result = calculateBOMCost({
      productionQuantity: 100,
      components: [{ name: 'Free Sample', quantityPerUnit: 1, uom: 'pcs', unitCost: 0, scrapYieldMode: 'scrap', scrapYieldPercent: 0 }],
    });
    expect(result.materialCostPerUnit).toBe(0);
    expect(result.totalCostPerUnit).toBe(0);
    expect(result.totalProductionCost).toBe(0);
  });
});

describe('BOM Basics: Multiple Components', () => {
  it('sums line costs from multiple components', () => {
    const result = calculateBOMCost({
      productionQuantity: 1,
      components: [
        { name: 'A', quantityPerUnit: 2, uom: 'pcs', unitCost: 10, scrapYieldMode: 'scrap', scrapYieldPercent: 0 },
        { name: 'B', quantityPerUnit: 3, uom: 'pcs', unitCost: 5, scrapYieldMode: 'scrap', scrapYieldPercent: 0 },
      ],
    });
    expect(result.materialCostPerUnit).toBe(35); // 20 + 15
  });

  it('handles mixed UOMs correctly', () => {
    const result = calculateBOMCost({
      productionQuantity: 1,
      components: [
        { name: 'Sheet', quantityPerUnit: 2.5, uom: 'kg', unitCost: 75, scrapYieldMode: 'scrap', scrapYieldPercent: 0 },
        { name: 'Bolt', quantityPerUnit: 4, uom: 'pcs', unitCost: 3, scrapYieldMode: 'scrap', scrapYieldPercent: 0 },
      ],
    });
    expect(result.materialCostPerUnit).toBe(199.5); // 187.5 + 12
  });
});

describe('BOM Basics: Quantity Scaling', () => {
  it('total production cost scales with quantity', () => {
    const result = calculateBOMCost({
      productionQuantity: 500,
      components: [{ name: 'A', quantityPerUnit: 1, uom: 'pcs', unitCost: 100, scrapYieldMode: 'scrap', scrapYieldPercent: 0 }],
    });
    expect(result.totalCostPerUnit).toBe(100);
    expect(result.totalProductionCost).toBe(50000);
    expect(result.totalMaterialCost).toBe(50000);
  });

  it('unit cost does not change with quantity', () => {
    const base = calculateBOMCost({
      productionQuantity: 1,
      components: [{ name: 'A', quantityPerUnit: 2, uom: 'kg', unitCost: 50, scrapYieldMode: 'scrap', scrapYieldPercent: 0 }],
    });
    const scaled = calculateBOMCost({
      productionQuantity: 10000,
      components: [{ name: 'A', quantityPerUnit: 2, uom: 'kg', unitCost: 50, scrapYieldMode: 'scrap', scrapYieldPercent: 0 }],
    });
    expect(base.totalCostPerUnit).toBe(scaled.totalCostPerUnit);
  });
});

// ─── Scrap/Yield ───

describe('Scrap/Yield: Adjusted Quantity', () => {
  it('0% scrap returns original quantity', () => {
    expect(calculateAdjustedQuantity(100, 'scrap', 0)).toBe(100);
  });

  it('5% scrap returns 100/0.95', () => {
    const adj = calculateAdjustedQuantity(100, 'scrap', 5);
    expect(adj).toBeCloseTo(105.2632, 3);
  });

  it('10% scrap returns 100/0.90', () => {
    const adj = calculateAdjustedQuantity(100, 'scrap', 10);
    expect(adj).toBeCloseTo(111.1111, 3);
  });

  it('50% scrap returns 100/0.50 = 200', () => {
    const adj = calculateAdjustedQuantity(100, 'scrap', 50);
    expect(adj).toBe(200);
  });

  it('near-100% scrap (99%) gives very large adjusted quantity', () => {
    const adj = calculateAdjustedQuantity(100, 'scrap', 99);
    expect(adj).toBeCloseTo(10000, 5);
  });

  it('yield mode: 95% yield is equivalent to 5% scrap', () => {
    const scrapAdj = calculateAdjustedQuantity(100, 'scrap', 5);
    const yieldAdj = calculateAdjustedQuantity(100, 'yield', 95);
    expect(scrapAdj).toBeCloseTo(yieldAdj, 10);
  });

  it('yield mode: 100% yield returns original quantity', () => {
    expect(calculateAdjustedQuantity(100, 'yield', 100)).toBe(100);
  });

  it('yield mode: 80% yield = 20% scrap', () => {
    const adj = calculateAdjustedQuantity(100, 'yield', 80);
    expect(adj).toBe(125); // 100/0.80
  });
});

describe('Scrap/Yield: Effective Scrap Percent', () => {
  it('scrap mode returns percent directly', () => {
    expect(getEffectiveScrapPercent('scrap', 5)).toBe(5);
  });

  it('yield mode converts to scrap: 95% yield = 5% scrap', () => {
    expect(getEffectiveScrapPercent('yield', 95)).toBe(5);
  });

  it('yield mode: 100% yield = 0% scrap', () => {
    expect(getEffectiveScrapPercent('yield', 100)).toBe(0);
  });
});

describe('Scrap/Yield: Line Cost Calculation', () => {
  it('5% scrap on 2.5kg at ₹75/kg', () => {
    const lr = calculateLineCost({
      name: 'Component A', quantityPerUnit: 2.5, uom: 'kg', unitCost: 75,
      scrapYieldMode: 'scrap', scrapYieldPercent: 5,
    });
    // 2.5 / 0.95 = 2.6316... × 75 = 197.37
    expect(lr.adjustedQuantity).toBeCloseTo(2.6316, 3);
    expect(lr.lineCost).toBeCloseTo(197.37, 1);
    expect(lr.effectiveScrapPercent).toBe(5);
  });

  it('0% scrap does not inflate cost', () => {
    const lr = calculateLineCost({
      name: 'Bolt', quantityPerUnit: 4, uom: 'pcs', unitCost: 3,
      scrapYieldMode: 'scrap', scrapYieldPercent: 0,
    });
    expect(lr.adjustedQuantity).toBe(4);
    expect(lr.lineCost).toBe(12);
  });

  it('2% scrap on 0.10kg at ₹300/kg', () => {
    const lr = calculateLineCost({
      name: 'Component C', quantityPerUnit: 0.10, uom: 'kg', unitCost: 300,
      scrapYieldMode: 'scrap', scrapYieldPercent: 2,
    });
    // 0.10 / 0.98 = 0.10204... × 300 = 30.61
    expect(lr.adjustedQuantity).toBeCloseTo(0.10204, 4);
    expect(lr.lineCost).toBeCloseTo(30.61, 1);
  });
});

// ─── Labour ───

describe('Labour Cost', () => {
  it('calculates labour hours × rate', () => {
    expect(calculateLabourCost({ hoursPerUnit: 0.5, ratePerHour: 150 })).toBe(75);
  });

  it('zero hours = zero cost', () => {
    expect(calculateLabourCost({ hoursPerUnit: 0, ratePerHour: 200 })).toBe(0);
  });

  it('zero rate = zero cost', () => {
    expect(calculateLabourCost({ hoursPerUnit: 2, ratePerHour: 0 })).toBe(0);
  });

  it('fractional hours', () => {
    expect(calculateLabourCost({ hoursPerUnit: 0.25, ratePerHour: 200 })).toBe(50);
  });
});

// ─── Machine Cost ───

describe('Machine Cost', () => {
  it('calculates machine hours × rate', () => {
    expect(calculateMachineCost({ hoursPerUnit: 0.25, ratePerHour: 200 })).toBe(50);
  });

  it('zero hours = zero cost', () => {
    expect(calculateMachineCost({ hoursPerUnit: 0, ratePerHour: 500 })).toBe(0);
  });

  it('high precision values', () => {
    expect(calculateMachineCost({ hoursPerUnit: 0.0833, ratePerHour: 300 })).toBeCloseTo(24.99, 1);
  });
});

// ─── Outside Processing ───

describe('Outside Processing', () => {
  it('single process', () => {
    expect(calculateOutsideProcessingCost([{ name: 'Plating', costPerUnit: 15 }])).toBe(15);
  });

  it('multiple processes sum correctly', () => {
    const total = calculateOutsideProcessingCost([
      { name: 'Plating', costPerUnit: 15 },
      { name: 'Heat Treatment', costPerUnit: 25 },
      { name: 'Painting', costPerUnit: 10 },
    ]);
    expect(total).toBe(50);
  });

  it('empty array returns 0', () => {
    expect(calculateOutsideProcessingCost([])).toBe(0);
  });
});

// ─── Tooling ───

describe('Tooling Cost', () => {
  it('amortizes tooling cost over quantity', () => {
    expect(calculateToolingCost({ toolingCost: 50000, amortizationQuantity: 10000 })).toBe(5);
  });

  it('small amortization qty = high per-unit cost', () => {
    expect(calculateToolingCost({ toolingCost: 50000, amortizationQuantity: 100 })).toBe(500);
  });

  it('large amortization qty = low per-unit cost', () => {
    expect(calculateToolingCost({ toolingCost: 50000, amortizationQuantity: 100000 })).toBe(0.5);
  });
});

// ─── Overhead ───

describe('Overhead: Per-Unit', () => {
  it('returns value directly', () => {
    expect(calculateOverheadCost({ method: 'per-unit', value: 20 }, 100, 50, 30)).toBe(20);
  });

  it('zero value = zero overhead', () => {
    expect(calculateOverheadCost({ method: 'per-unit', value: 0 }, 100, 50, 30)).toBe(0);
  });
});

describe('Overhead: Percentage', () => {
  it('10% of material cost', () => {
    expect(calculateOverheadCost({ method: 'percentage', value: 10, base: 'material' }, 200, 75, 50)).toBe(20);
  });

  it('10% of labour cost', () => {
    expect(calculateOverheadCost({ method: 'percentage', value: 10, base: 'labour' }, 200, 75, 50)).toBe(7.5);
  });

  it('10% of machine cost', () => {
    expect(calculateOverheadCost({ method: 'percentage', value: 10, base: 'machine' }, 200, 75, 50)).toBe(5);
  });

  it('10% of direct manufacturing cost (material + labour + machine)', () => {
    expect(calculateOverheadCost({ method: 'percentage', value: 10, base: 'direct-manufacturing' }, 200, 75, 50)).toBe(32.5);
  });

  it('50% overhead', () => {
    expect(calculateOverheadCost({ method: 'percentage', value: 50, base: 'material' }, 100, 0, 0)).toBe(50);
  });
});

// ─── Pricing ───

describe('Pricing: Selling Price', () => {
  it('25% gross margin: ₹100 → ₹133.33', () => {
    const sp = calculateSellingPrice(100, { method: 'margin', percent: 25 });
    expect(sp).toBeCloseTo(133.33, 1);
  });

  it('25% markup: ₹100 → ₹125', () => {
    const sp = calculateSellingPrice(100, { method: 'markup', percent: 25 });
    expect(sp).toBe(125);
  });

  it('margin and markup produce different results at same %', () => {
    const margin = calculateSellingPrice(100, { method: 'margin', percent: 25 });
    const markup = calculateSellingPrice(100, { method: 'markup', percent: 25 });
    expect(margin).toBeGreaterThan(markup);
  });

  it('0% margin returns cost unchanged', () => {
    const sp = calculateSellingPrice(250, { method: 'margin', percent: 0 });
    expect(sp).toBe(250);
  });

  it('0% markup returns cost unchanged', () => {
    const sp = calculateSellingPrice(250, { method: 'markup', percent: 0 });
    expect(sp).toBe(250);
  });

  it('50% margin: cost × 2', () => {
    const sp = calculateSellingPrice(100, { method: 'margin', percent: 50 });
    expect(sp).toBe(200);
  });

  it('100% markup: cost × 2', () => {
    const sp = calculateSellingPrice(100, { method: 'markup', percent: 100 });
    expect(sp).toBe(200);
  });

  it('high margin (90%): cost / 0.10', () => {
    const sp = calculateSellingPrice(100, { method: 'margin', percent: 90 });
    expect(sp).toBeCloseTo(1000, 5);
  });
});


// ─── Production Quantity ───

describe('Production Quantity Variations', () => {
  const baseComponents: BOMComponent[] = [
    { name: 'A', quantityPerUnit: 1, uom: 'pcs', unitCost: 100, scrapYieldMode: 'scrap', scrapYieldPercent: 0 },
  ];

  it('quantity = 1', () => {
    const r = calculateBOMCost({ productionQuantity: 1, components: baseComponents });
    expect(r.totalProductionCost).toBe(100);
  });

  it('quantity = 10', () => {
    const r = calculateBOMCost({ productionQuantity: 10, components: baseComponents });
    expect(r.totalProductionCost).toBe(1000);
  });

  it('quantity = 100', () => {
    const r = calculateBOMCost({ productionQuantity: 100, components: baseComponents });
    expect(r.totalProductionCost).toBe(10000);
  });

  it('quantity = 1000', () => {
    const r = calculateBOMCost({ productionQuantity: 1000, components: baseComponents });
    expect(r.totalProductionCost).toBe(100000);
  });

  it('custom quantity = 7777', () => {
    const r = calculateBOMCost({ productionQuantity: 7777, components: baseComponents });
    expect(r.totalProductionCost).toBe(777700);
  });

  it('productionQuantity is stored in result', () => {
    const r = calculateBOMCost({ productionQuantity: 500, components: baseComponents });
    expect(r.productionQuantity).toBe(500);
  });
});

// ─── Cost Breakdown ───

describe('Cost Breakdown', () => {
  it('single category = 100%', () => {
    const r = calculateBOMCost({
      productionQuantity: 1,
      components: [{ name: 'A', quantityPerUnit: 1, uom: 'pcs', unitCost: 100, scrapYieldMode: 'scrap', scrapYieldPercent: 0 }],
    });
    expect(r.breakdown.length).toBe(1);
    expect(r.breakdown[0].category).toBe('Material');
    expect(r.breakdown[0].percentage).toBeCloseTo(100, 5);
  });

  it('percentages sum to approximately 100%', () => {
    const r = calculateBOMCost({
      productionQuantity: 100,
      components: [{ name: 'A', quantityPerUnit: 2, uom: 'kg', unitCost: 75, scrapYieldMode: 'scrap', scrapYieldPercent: 5 }],
      labour: { hoursPerUnit: 0.5, ratePerHour: 150 },
      machine: { hoursPerUnit: 0.25, ratePerHour: 200 },
      outsideProcesses: [{ name: 'Plating', costPerUnit: 15 }],
      tooling: { toolingCost: 50000, amortizationQuantity: 10000 },
      overhead: { method: 'per-unit', value: 20 },
      additionalCosts: [{ name: 'Packaging', costPerUnit: 5 }],
    });
    const totalPercent = r.breakdown.reduce((sum, b) => sum + b.percentage, 0);
    expect(totalPercent).toBeCloseTo(100, 1);
  });

  it('category amounts reconcile to total cost per unit', () => {
    const r = calculateBOMCost({
      productionQuantity: 50,
      components: [
        { name: 'A', quantityPerUnit: 1, uom: 'pcs', unitCost: 200, scrapYieldMode: 'scrap', scrapYieldPercent: 3 },
      ],
      labour: { hoursPerUnit: 1, ratePerHour: 100 },
      overhead: { method: 'per-unit', value: 30 },
    });
    const totalFromBreakdown = r.breakdown.reduce((sum, b) => sum + b.amount, 0);
    expect(totalFromBreakdown).toBeCloseTo(r.totalCostPerUnit, 10);
  });

  it('only non-zero categories appear in breakdown', () => {
    const r = calculateBOMCost({
      productionQuantity: 1,
      components: [{ name: 'A', quantityPerUnit: 1, uom: 'pcs', unitCost: 50, scrapYieldMode: 'scrap', scrapYieldPercent: 0 }],
      labour: { hoursPerUnit: 0.5, ratePerHour: 100 },
    });
    expect(r.breakdown.length).toBe(2); // Material + Labour only
    expect(r.breakdown.find(b => b.category === 'Machine')).toBeUndefined();
  });
});

// ─── Numerical Precision ───

describe('Numerical Precision', () => {
  it('no intermediate rounding in scrap calculation', () => {
    // 2.5 / 0.95 = 2.631578947368421... × 75 = 197.368421...
    const lr = calculateLineCost({
      name: 'A', quantityPerUnit: 2.5, uom: 'kg', unitCost: 75,
      scrapYieldMode: 'scrap', scrapYieldPercent: 5,
    });
    // Verify it's NOT rounded to 2.63 × 75 = 197.25 (intermediate rounding)
    expect(lr.lineCost).toBeCloseTo(197.3684, 3);
  });

  it('full precision maintained across multiple lines', () => {
    const r = calculateBOMCost({
      productionQuantity: 1,
      components: [
        { name: 'A', quantityPerUnit: 2.5, uom: 'kg', unitCost: 75, scrapYieldMode: 'scrap', scrapYieldPercent: 5 },
        { name: 'B', quantityPerUnit: 4, uom: 'pcs', unitCost: 3, scrapYieldMode: 'scrap', scrapYieldPercent: 0 },
        { name: 'C', quantityPerUnit: 0.10, uom: 'kg', unitCost: 300, scrapYieldMode: 'scrap', scrapYieldPercent: 2 },
      ],
    });
    // Sum should be exact (no cumulative rounding)
    const expectedSum = r.lineResults.reduce((s, lr) => s + lr.lineCost, 0);
    expect(r.materialCostPerUnit).toBe(expectedSum);
  });

  it('total production cost = unit cost × qty exactly', () => {
    const r = calculateBOMCost({
      productionQuantity: 333,
      components: [{ name: 'A', quantityPerUnit: 1.5, uom: 'kg', unitCost: 77.77, scrapYieldMode: 'scrap', scrapYieldPercent: 3 }],
    });
    expect(r.totalProductionCost).toBe(r.totalCostPerUnit * 333);
  });
});

// ─── Validation ───

describe('Validation: Production Quantity', () => {
  it('rejects 0', () => {
    expect(validateProductionQuantity(0)).not.toBeNull();
  });

  it('rejects negative', () => {
    expect(validateProductionQuantity(-5)).not.toBeNull();
  });

  it('rejects NaN', () => {
    expect(validateProductionQuantity(NaN)).not.toBeNull();
  });

  it('rejects Infinity', () => {
    expect(validateProductionQuantity(Infinity)).not.toBeNull();
  });

  it('accepts 1', () => {
    expect(validateProductionQuantity(1)).toBeNull();
  });

  it('accepts large number', () => {
    expect(validateProductionQuantity(1000000)).toBeNull();
  });
});

describe('Validation: Component', () => {
  it('rejects empty name', () => {
    const err = validateComponent({ name: '', quantityPerUnit: 1, uom: 'pcs', unitCost: 10, scrapYieldMode: 'scrap', scrapYieldPercent: 0 }, 0);
    expect(err).not.toBeNull();
    expect(err!.field).toContain('name');
  });

  it('rejects negative quantity', () => {
    const err = validateComponent({ name: 'A', quantityPerUnit: -1, uom: 'pcs', unitCost: 10, scrapYieldMode: 'scrap', scrapYieldPercent: 0 }, 0);
    expect(err).not.toBeNull();
  });

  it('rejects negative unit cost', () => {
    const err = validateComponent({ name: 'A', quantityPerUnit: 1, uom: 'pcs', unitCost: -5, scrapYieldMode: 'scrap', scrapYieldPercent: 0 }, 0);
    expect(err).not.toBeNull();
  });

  it('rejects scrap >= 100%', () => {
    const err = validateComponent({ name: 'A', quantityPerUnit: 1, uom: 'pcs', unitCost: 10, scrapYieldMode: 'scrap', scrapYieldPercent: 100 }, 0);
    expect(err).not.toBeNull();
  });

  it('rejects yield <= 0%', () => {
    const err = validateComponent({ name: 'A', quantityPerUnit: 1, uom: 'pcs', unitCost: 10, scrapYieldMode: 'yield', scrapYieldPercent: 0 }, 0);
    expect(err).not.toBeNull();
  });

  it('rejects yield > 100%', () => {
    const err = validateComponent({ name: 'A', quantityPerUnit: 1, uom: 'pcs', unitCost: 10, scrapYieldMode: 'yield', scrapYieldPercent: 101 }, 0);
    expect(err).not.toBeNull();
  });

  it('accepts valid component', () => {
    const err = validateComponent({ name: 'A', quantityPerUnit: 2.5, uom: 'kg', unitCost: 75, scrapYieldMode: 'scrap', scrapYieldPercent: 5 }, 0);
    expect(err).toBeNull();
  });
});

describe('Validation: Labour', () => {
  it('rejects negative hours', () => {
    expect(validateLabour({ hoursPerUnit: -1, ratePerHour: 100 })).not.toBeNull();
  });

  it('rejects NaN rate', () => {
    expect(validateLabour({ hoursPerUnit: 1, ratePerHour: NaN })).not.toBeNull();
  });

  it('accepts zero hours', () => {
    expect(validateLabour({ hoursPerUnit: 0, ratePerHour: 100 })).toBeNull();
  });
});

describe('Validation: Machine', () => {
  it('rejects negative hours', () => {
    expect(validateMachine({ hoursPerUnit: -0.5, ratePerHour: 200 })).not.toBeNull();
  });

  it('accepts valid input', () => {
    expect(validateMachine({ hoursPerUnit: 0.25, ratePerHour: 200 })).toBeNull();
  });
});

describe('Validation: Outside Process', () => {
  it('rejects empty name', () => {
    expect(validateOutsideProcess({ name: '', costPerUnit: 10 }, 0)).not.toBeNull();
  });

  it('rejects negative cost', () => {
    expect(validateOutsideProcess({ name: 'Plating', costPerUnit: -5 }, 0)).not.toBeNull();
  });
});

describe('Validation: Tooling', () => {
  it('rejects zero amortization quantity', () => {
    expect(validateTooling({ toolingCost: 50000, amortizationQuantity: 0 })).not.toBeNull();
  });

  it('rejects negative tooling cost', () => {
    expect(validateTooling({ toolingCost: -1000, amortizationQuantity: 100 })).not.toBeNull();
  });

  it('accepts valid tooling', () => {
    expect(validateTooling({ toolingCost: 50000, amortizationQuantity: 10000 })).toBeNull();
  });
});

describe('Validation: Overhead', () => {
  it('rejects negative value', () => {
    expect(validateOverhead({ method: 'per-unit', value: -10 })).not.toBeNull();
  });

  it('rejects percentage without base', () => {
    expect(validateOverhead({ method: 'percentage', value: 10 })).not.toBeNull();
  });

  it('accepts percentage with base', () => {
    expect(validateOverhead({ method: 'percentage', value: 10, base: 'material' })).toBeNull();
  });
});

describe('Validation: Pricing', () => {
  it('rejects margin >= 100%', () => {
    expect(validatePricing({ method: 'margin', percent: 100 })).not.toBeNull();
  });

  it('rejects negative percent', () => {
    expect(validatePricing({ method: 'markup', percent: -5 })).not.toBeNull();
  });

  it('accepts valid margin', () => {
    expect(validatePricing({ method: 'margin', percent: 25 })).toBeNull();
  });

  it('accepts high markup', () => {
    expect(validatePricing({ method: 'markup', percent: 200 })).toBeNull();
  });
});

describe('Validation: Full Input', () => {
  it('rejects empty components array', () => {
    const err = validateBOMCostInput({ productionQuantity: 100, components: [] });
    expect(err).not.toBeNull();
    expect(err!.field).toBe('components');
  });

  it('returns first error found', () => {
    const err = validateBOMCostInput({
      productionQuantity: 0, // first error
      components: [{ name: '', quantityPerUnit: 1, uom: 'pcs', unitCost: 10, scrapYieldMode: 'scrap', scrapYieldPercent: 0 }],
    });
    expect(err!.field).toBe('productionQuantity');
  });
});

// ─── Full Calculation Integration ───

describe('Full Calculation: Spec Case 1 — Basic BOM', () => {
  it('2 kg × ₹75/kg + 4 pcs × ₹3/pc = ₹162/unit', () => {
    const r = calculateBOMCost({
      productionQuantity: 1,
      components: [
        { name: 'A', quantityPerUnit: 2, uom: 'kg', unitCost: 75, scrapYieldMode: 'scrap', scrapYieldPercent: 0 },
        { name: 'B', quantityPerUnit: 4, uom: 'pcs', unitCost: 3, scrapYieldMode: 'scrap', scrapYieldPercent: 0 },
      ],
    });
    expect(r.materialCostPerUnit).toBe(162);
    expect(r.totalCostPerUnit).toBe(162);
  });
});

describe('Full Calculation: Spec Case 2 — Scrap', () => {
  it('100 good units at ₹10/unit with 5% scrap', () => {
    const r = calculateBOMCost({
      productionQuantity: 1,
      components: [
        { name: 'A', quantityPerUnit: 100, uom: 'pcs', unitCost: 10, scrapYieldMode: 'scrap', scrapYieldPercent: 5 },
      ],
    });
    // Adjusted: 100 / 0.95 = 105.2632 × ₹10 = ₹1052.63
    expect(r.lineResults[0].adjustedQuantity).toBeCloseTo(105.2632, 3);
    expect(r.materialCostPerUnit).toBeCloseTo(1052.63, 1);
  });
});

describe('Full Calculation: Spec Case 3 — Full Manufacturing Cost', () => {
  it('matches worked example from spec', () => {
    const r = calculateBOMCost({
      productionQuantity: 500,
      components: [
        { name: 'Component A', quantityPerUnit: 2.5, uom: 'kg', unitCost: 75, scrapYieldMode: 'scrap', scrapYieldPercent: 5 },
        { name: 'Component B', quantityPerUnit: 4, uom: 'pcs', unitCost: 3, scrapYieldMode: 'scrap', scrapYieldPercent: 0 },
        { name: 'Component C', quantityPerUnit: 0.10, uom: 'kg', unitCost: 300, scrapYieldMode: 'scrap', scrapYieldPercent: 2 },
      ],
      labour: { hoursPerUnit: 0.5, ratePerHour: 150 },
      machine: { hoursPerUnit: 0.25, ratePerHour: 200 },
      overhead: { method: 'percentage', value: 10, base: 'direct-manufacturing' },
      pricing: { method: 'margin', percent: 25 },
    });

    // Material: 197.37 + 12.00 + 30.61 ≈ 239.98
    expect(r.materialCostPerUnit).toBeCloseTo(239.98, 0);

    // Labour: 75, Machine: 50
    expect(r.labourCostPerUnit).toBe(75);
    expect(r.machineCostPerUnit).toBe(50);

    // Direct mfg cost: material + labour + machine
    const directMfg = r.materialCostPerUnit + r.labourCostPerUnit + r.machineCostPerUnit;
    expect(directMfg).toBeCloseTo(364.98, 0);

    // Overhead: 10% of direct mfg
    expect(r.overheadCostPerUnit).toBeCloseTo(36.50, 0);

    // Total: ~401.48
    expect(r.totalCostPerUnit).toBeCloseTo(401.48, 0);

    // Total production cost: ~200,740
    expect(r.totalProductionCost).toBeCloseTo(200740, -1);

    // Selling price at 25% margin: ~535.31
    expect(r.pricing).toBeDefined();
    expect(r.pricing!.sellingPricePerUnit).toBeCloseTo(535.31, 0);

    // Gross profit / unit: selling - cost ≈ 133.83
    expect(r.pricing!.grossProfitPerUnit).toBeCloseTo(133.83, 0);
  });
});

// ─── Calculator Registry Integration ───

describe('Calculator Registry', () => {
  it('BOM Cost Calculator is registered', async () => {
    const { calculators } = await import('../src/lib/calculators');
    const bomCalc = calculators.find(c => c.href === '/bom-cost-calculator/');
    expect(bomCalc).toBeDefined();
    expect(bomCalc!.name).toBe('BOM Cost Calculator');
    expect(bomCalc!.category).toBe('Costing');
  });
});

// ─── Material Library (canonical check) ───

describe('Material Library: No Duplicate', () => {
  it('uses canonical materials.ts', async () => {
    const { materials } = await import('../src/lib/materials');
    expect(materials).toBeDefined();
    expect(materials.length).toBeGreaterThan(0);
    // Verify no bom-specific material file exists
    // This test simply confirms the canonical library is importable
  });
});

// ─── Formatting Utilities ───

describe('Formatting', () => {
  it('formatCost handles zero', () => {
    expect(formatCost(0)).toBe('0');
  });

  it('formatCost handles large numbers with Indian formatting', () => {
    const result = formatCost(125000);
    expect(result).toContain('1,25,000');
  });

  it('formatCost handles small decimals', () => {
    const result = formatCost(0.5);
    expect(result).toBe('0.5000');
  });

  it('formatQuantity handles integers', () => {
    expect(formatQuantity(500)).toContain('500');
  });

  it('formatPercent handles integer', () => {
    expect(formatPercent(25)).toBe('25%');
  });

  it('formatPercent handles decimal', () => {
    expect(formatPercent(33.33)).toBe('33.33%');
  });
});

// ─── SUPPORTED_UOMS ───

describe('UOM Support', () => {
  it('includes expected units', () => {
    expect(SUPPORTED_UOMS).toContain('pcs');
    expect(SUPPORTED_UOMS).toContain('kg');
    expect(SUPPORTED_UOMS).toContain('g');
    expect(SUPPORTED_UOMS).toContain('tonne');
    expect(SUPPORTED_UOMS).toContain('m');
    expect(SUPPORTED_UOMS).toContain('mm');
    expect(SUPPORTED_UOMS).toContain('L');
    expect(SUPPORTED_UOMS).toContain('set');
    expect(SUPPORTED_UOMS).toContain('lot');
  });
});
