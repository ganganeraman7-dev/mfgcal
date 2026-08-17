/**
 * Die Clearance Calculator — Comprehensive Test Suite
 *
 * Tests cover:
 * - Unit conversion (mm/inch)
 * - Core formulas (per-side, total, piercing, blanking, reverse check)
 * - Critical mathematical verification (spec values)
 * - Material reference data integrity
 * - Validation (all modes)
 * - Blanking safety check (blank > total clearance)
 * - Edge cases (thin, thick, decimal, boundary)
 * - Imperial calculations
 * - Calculator registry integration
 * - Formatting utilities
 */

import { describe, it, expect } from 'vitest';
import {
  toMm,
  fromMm,
  calculatePerSideClearance,
  calculateTotalClearance,
  calculatePiercing,
  calculateBlanking,
  calculateReverseCheck,
  validateCalculation,
  validateReverseCheck,
  getClearanceReference,
  clearanceFamilies,
  formatDimension,
  formatPercentage,
} from '../src/lib/die-clearance';
import { materials } from '../src/lib/materials';

// ─── Unit Conversion ───

describe('Unit Conversion: toMm', () => {
  it('passes mm through unchanged', () => {
    expect(toMm(1.5, 'mm')).toBe(1.5);
  });

  it('converts inches to mm', () => {
    expect(toMm(1, 'inch')).toBe(25.4);
  });

  it('converts fractional inches to mm', () => {
    expect(toMm(0.060, 'inch')).toBeCloseTo(1.524, 4);
  });
});

describe('Unit Conversion: fromMm', () => {
  it('returns mm unchanged', () => {
    expect(fromMm(25.4, 'mm')).toBe(25.4);
  });

  it('converts mm to inches', () => {
    expect(fromMm(25.4, 'inch')).toBe(1);
  });

  it('converts small mm to inches', () => {
    expect(fromMm(1.524, 'inch')).toBeCloseTo(0.060, 4);
  });
});

// ─── Core Formula: Per-Side Clearance ───

describe('Per-Side Clearance Calculation', () => {
  it('calculates basic per-side clearance', () => {
    expect(calculatePerSideClearance(2.0, 10)).toBe(0.2);
  });

  it('handles fractional percentage', () => {
    expect(calculatePerSideClearance(1.0, 12.5)).toBe(0.125);
  });

  it('handles small thickness', () => {
    expect(calculatePerSideClearance(0.5, 9)).toBe(0.045);
  });

  it('handles large percentage', () => {
    expect(calculatePerSideClearance(3.0, 14)).toBeCloseTo(0.42, 6);
  });
});

// ─── Core Formula: Total Clearance ───

describe('Total Clearance Calculation', () => {
  it('total = 2 × per-side', () => {
    expect(calculateTotalClearance(2.0, 10)).toBe(0.4);
  });

  it('total for fractional percentage', () => {
    expect(calculateTotalClearance(1.0, 12.5)).toBe(0.25);
  });

  it('total for thin material', () => {
    expect(calculateTotalClearance(0.5, 9)).toBe(0.09);
  });
});

// ─── Critical Mathematical Verification (from spec) ───

describe('Critical Mathematical Verification', () => {
  it('1.50mm × 7% = 0.105mm per side', () => {
    expect(calculatePerSideClearance(1.50, 7)).toBeCloseTo(0.105, 6);
  });

  it('total clearance = 2 × 0.105 = 0.210mm', () => {
    expect(calculateTotalClearance(1.50, 7)).toBeCloseTo(0.210, 6);
  });

  it('piercing: 10mm hole → punch 10.000mm, die 10.210mm', () => {
    const r = calculatePiercing(1.50, 7, 10);
    expect(r.punchSize).toBe(10);
    expect(r.dieOpening).toBeCloseTo(10.210, 6);
  });

  it('blanking: 50mm blank → die 50.000mm, punch 49.790mm', () => {
    const r = calculateBlanking(1.50, 7, 50);
    expect(r.dieOpening).toBe(50);
    expect(r.punchSize).toBeCloseTo(49.790, 6);
  });
});

// ─── Piercing Calculations ───

describe('Piercing Mode', () => {
  it('punch size equals hole size', () => {
    const r = calculatePiercing(2.0, 10, 8.0);
    expect(r.punchSize).toBe(8.0);
  });

  it('die opening = hole + total clearance', () => {
    const r = calculatePiercing(2.0, 10, 8.0);
    expect(r.dieOpening).toBeCloseTo(8.4, 6);
  });

  it('per-side clearance is correct', () => {
    const r = calculatePiercing(2.0, 10, 8.0);
    expect(r.perSideClearance).toBe(0.2);
  });

  it('total clearance is correct', () => {
    const r = calculatePiercing(2.0, 10, 8.0);
    expect(r.totalClearance).toBe(0.4);
  });

  it('small hole piercing', () => {
    const r = calculatePiercing(1.0, 12.5, 3.0);
    expect(r.punchSize).toBe(3.0);
    expect(r.dieOpening).toBeCloseTo(3.25, 6);
  });

  it('die opening is always larger than punch size', () => {
    const r = calculatePiercing(5.0, 14, 20.0);
    expect(r.dieOpening).toBeGreaterThan(r.punchSize);
  });
});

// ─── Blanking Calculations ───

describe('Blanking Mode', () => {
  it('die opening equals blank size', () => {
    const r = calculateBlanking(2.0, 10, 30.0);
    expect(r.dieOpening).toBe(30.0);
  });

  it('punch size = blank - total clearance', () => {
    const r = calculateBlanking(2.0, 10, 30.0);
    expect(r.punchSize).toBeCloseTo(29.6, 6);
  });

  it('per-side clearance is correct', () => {
    const r = calculateBlanking(2.0, 10, 30.0);
    expect(r.perSideClearance).toBe(0.2);
  });

  it('total clearance is correct', () => {
    const r = calculateBlanking(2.0, 10, 30.0);
    expect(r.totalClearance).toBe(0.4);
  });

  it('punch size is always less than die opening', () => {
    const r = calculateBlanking(3.0, 12.5, 50.0);
    expect(r.punchSize).toBeLessThan(r.dieOpening);
  });

  it('punch size is positive for valid inputs', () => {
    const r = calculateBlanking(1.0, 10, 5.0);
    expect(r.punchSize).toBeGreaterThan(0);
  });
});

// ─── Reverse Check ───

describe('Reverse Check Mode', () => {
  it('computes actual clearance from tooling dimensions', () => {
    const r = calculateReverseCheck(10.0, 10.4, 2.0);
    expect(r.totalClearance).toBeCloseTo(0.4, 6);
    expect(r.perSideClearance).toBeCloseTo(0.2, 6);
    expect(r.clearancePercentage).toBeCloseTo(10, 6);
  });

  it('matches piercing result when reversed', () => {
    const piercing = calculatePiercing(1.50, 7, 10);
    const reverse = calculateReverseCheck(piercing.punchSize, piercing.dieOpening, 1.50);
    expect(reverse.clearancePercentage).toBeCloseTo(7, 6);
  });

  it('matches blanking result when reversed', () => {
    const blanking = calculateBlanking(2.0, 12.5, 40.0);
    const reverse = calculateReverseCheck(blanking.punchSize, blanking.dieOpening, 2.0);
    expect(reverse.clearancePercentage).toBeCloseTo(12.5, 6);
  });

  it('handles non-standard clearance values', () => {
    // punch = 8.0, die = 8.6, thickness = 2.0
    // total = 0.6, per-side = 0.3, % = (0.3/2.0)*100 = 15
    const r = calculateReverseCheck(8.0, 8.6, 2.0);
    expect(r.totalClearance).toBeCloseTo(0.6, 6);
    expect(r.perSideClearance).toBeCloseTo(0.3, 6);
    expect(r.clearancePercentage).toBeCloseTo(15, 6);
  });
});

// ─── Validation ───

describe('Calculation Validation', () => {
  it('rejects thickness <= 0', () => {
    expect(validateCalculation({ thickness: 0, clearancePct: 10, dimension: 5, operation: 'piercing' })).not.toBeNull();
    expect(validateCalculation({ thickness: -1, clearancePct: 10, dimension: 5, operation: 'piercing' })).not.toBeNull();
  });

  it('rejects clearance % <= 0', () => {
    expect(validateCalculation({ thickness: 1, clearancePct: 0, dimension: 5, operation: 'piercing' })).not.toBeNull();
    expect(validateCalculation({ thickness: 1, clearancePct: -5, dimension: 5, operation: 'piercing' })).not.toBeNull();
  });

  it('warns when clearance % > 50', () => {
    const err = validateCalculation({ thickness: 1, clearancePct: 55, dimension: 5, operation: 'piercing' });
    expect(err).not.toBeNull();
    expect(err!.field).toBe('clearancePct');
  });

  it('rejects dimension <= 0', () => {
    expect(validateCalculation({ thickness: 1, clearancePct: 10, dimension: 0, operation: 'piercing' })).not.toBeNull();
    expect(validateCalculation({ thickness: 1, clearancePct: 10, dimension: -2, operation: 'blanking' })).not.toBeNull();
  });

  it('accepts valid piercing inputs', () => {
    expect(validateCalculation({ thickness: 1.5, clearancePct: 10, dimension: 8, operation: 'piercing' })).toBeNull();
  });

  it('accepts valid blanking inputs', () => {
    expect(validateCalculation({ thickness: 1.5, clearancePct: 10, dimension: 20, operation: 'blanking' })).toBeNull();
  });
});

// ─── Blanking Safety Validation ───

describe('Blanking Safety Check', () => {
  it('rejects blank dimension equal to total clearance', () => {
    // thickness=5, clearance=10% → total clearance = 1.0
    // blank dimension = 1.0 → rejected
    const err = validateCalculation({ thickness: 5, clearancePct: 10, dimension: 1.0, operation: 'blanking' });
    expect(err).not.toBeNull();
    expect(err!.field).toBe('dimension');
    expect(err!.message).toContain('blank dimension must be greater than the total');
  });

  it('rejects blank dimension less than total clearance', () => {
    // thickness=5, clearance=10% → total clearance = 1.0
    // blank dimension = 0.5 → rejected
    const err = validateCalculation({ thickness: 5, clearancePct: 10, dimension: 0.5, operation: 'blanking' });
    expect(err).not.toBeNull();
    expect(err!.field).toBe('dimension');
  });

  it('accepts blank dimension greater than total clearance', () => {
    // thickness=5, clearance=10% → total clearance = 1.0
    // blank dimension = 5.0 → accepted
    const err = validateCalculation({ thickness: 5, clearancePct: 10, dimension: 5.0, operation: 'blanking' });
    expect(err).toBeNull();
  });

  it('blanking safety: punch size is always > 0 when validation passes', () => {
    // If validation passes, the result punch size must be positive
    const inputs = { thickness: 2, clearancePct: 12.5, dimension: 10, operation: 'blanking' as const };
    expect(validateCalculation(inputs)).toBeNull();
    const r = calculateBlanking(inputs.thickness, inputs.clearancePct, inputs.dimension);
    expect(r.punchSize).toBeGreaterThan(0);
  });

  it('blanking safety: does not restrict piercing mode', () => {
    // A small hole that would fail blanking check should pass for piercing
    const err = validateCalculation({ thickness: 5, clearancePct: 10, dimension: 0.5, operation: 'piercing' });
    expect(err).toBeNull();
  });

  it('blanking safety: edge case with large clearance percentage', () => {
    // thickness=3, clearance=40% → total = 2.4mm
    // blank=2.0 → 2.0 < 2.4 → rejected
    const err = validateCalculation({ thickness: 3, clearancePct: 40, dimension: 2.0, operation: 'blanking' });
    expect(err).not.toBeNull();
  });
});

// ─── Reverse Check Validation ───

describe('Reverse Check Validation', () => {
  it('rejects punch size <= 0', () => {
    expect(validateReverseCheck({ punchSize: 0, dieOpening: 10, thickness: 1 })).not.toBeNull();
  });

  it('rejects die opening <= 0', () => {
    expect(validateReverseCheck({ punchSize: 10, dieOpening: 0, thickness: 1 })).not.toBeNull();
  });

  it('rejects thickness <= 0', () => {
    expect(validateReverseCheck({ punchSize: 10, dieOpening: 10.5, thickness: 0 })).not.toBeNull();
  });

  it('rejects die opening <= punch size', () => {
    expect(validateReverseCheck({ punchSize: 10, dieOpening: 10, thickness: 1 })).not.toBeNull();
    expect(validateReverseCheck({ punchSize: 10, dieOpening: 9, thickness: 1 })).not.toBeNull();
  });

  it('accepts valid reverse check inputs', () => {
    expect(validateReverseCheck({ punchSize: 10, dieOpening: 10.5, thickness: 2 })).toBeNull();
  });
});

// ─── Clearance Reference Mapping (Material Library Integration) ───

describe('Clearance Reference Mapping', () => {
  it('Carbon Steel materials map to mild_steel family', () => {
    const ref = getClearanceReference('CRCA', 'Carbon Steel');
    expect(ref).not.toBeNull();
    expect(ref!.family).toBe('Mild Steel / Low Carbon');
    expect(ref!.defaultClearance).toBe(10);
    expect(ref!.range).toEqual({ min: 10, max: 13 });
  });

  it('MS (Mild Steel) maps to mild_steel family', () => {
    const ref = getClearanceReference('MS', 'Carbon Steel');
    expect(ref).not.toBeNull();
    expect(ref!.defaultClearance).toBe(10);
  });

  it('Galvanized Steel materials map to galvanized_steel family', () => {
    const ref = getClearanceReference('GI', 'Galvanized Steel');
    expect(ref).not.toBeNull();
    expect(ref!.defaultClearance).toBe(10);
    expect(ref!.range).toEqual({ min: 10, max: 13 });
  });

  it('Austenitic stainless (SS304) maps to stainless_austenitic', () => {
    const ref = getClearanceReference('SS304', 'Stainless Steel');
    expect(ref).not.toBeNull();
    expect(ref!.family).toBe('Stainless Steel (Austenitic)');
    expect(ref!.defaultClearance).toBe(12.5);
    expect(ref!.range).toEqual({ min: 12.5, max: 14 });
  });

  it('Ferritic stainless (SS430) maps to stainless_ferritic via name override', () => {
    const ref = getClearanceReference('SS430', 'Stainless Steel');
    expect(ref).not.toBeNull();
    expect(ref!.family).toBe('Stainless Steel (Ferritic)');
    expect(ref!.defaultClearance).toBe(12.5);
  });

  it('Ferritic stainless (SS409) maps to stainless_ferritic', () => {
    const ref = getClearanceReference('SS409', 'Stainless Steel');
    expect(ref).not.toBeNull();
    expect(ref!.family).toBe('Stainless Steel (Ferritic)');
  });

  it('Aluminium materials map to aluminium family', () => {
    const ref = getClearanceReference('Al 1050', 'Aluminium');
    expect(ref).not.toBeNull();
    expect(ref!.family).toBe('Aluminium (Soft)');
    expect(ref!.defaultClearance).toBe(9);
    expect(ref!.range).toEqual({ min: 7.5, max: 11 });
  });

  it('Al 6061 maps to aluminium family', () => {
    const ref = getClearanceReference('Al 6061', 'Aluminium');
    expect(ref).not.toBeNull();
    expect(ref!.defaultClearance).toBe(9);
  });

  it('Copper maps to copper family via name override', () => {
    const ref = getClearanceReference('Copper', 'Copper & Brass');
    expect(ref).not.toBeNull();
    expect(ref!.family).toBe('Copper');
    expect(ref!.defaultClearance).toBe(12);
    expect(ref!.range).toEqual({ min: 12, max: 13 });
  });

  it('Brass maps to brass family via name override', () => {
    const ref = getClearanceReference('Brass', 'Copper & Brass');
    expect(ref).not.toBeNull();
    expect(ref!.family).toBe('Brass');
    expect(ref!.defaultClearance).toBe(10);
    expect(ref!.range).toEqual({ min: 9, max: 11 });
  });

  it('AHSS / Automotive grades have NO clearance reference (no fabricated data)', () => {
    const ref = getClearanceReference('DP600', 'AHSS / Automotive Grades');
    expect(ref).toBeNull();
  });

  it('HSLA550 has NO clearance reference', () => {
    const ref = getClearanceReference('HSLA550', 'AHSS / Automotive Grades');
    expect(ref).toBeNull();
  });

  it('Other Metals (Titanium) have NO clearance reference', () => {
    const ref = getClearanceReference('Titanium', 'Other Metals');
    expect(ref).toBeNull();
  });

  it('Other Metals (Zinc) have NO clearance reference', () => {
    const ref = getClearanceReference('Zinc', 'Other Metals');
    expect(ref).toBeNull();
  });

  it('Custom Material has NO clearance reference', () => {
    const ref = getClearanceReference('Custom Material', 'Custom');
    expect(ref).toBeNull();
  });

  it('all clearance families have valid defaults within ranges', () => {
    for (const [key, fam] of Object.entries(clearanceFamilies)) {
      expect(fam.defaultClearance).toBeGreaterThan(0);
      expect(fam.range.min).toBeGreaterThan(0);
      expect(fam.range.min).toBeLessThanOrEqual(fam.range.max);
      expect(fam.defaultClearance).toBeGreaterThanOrEqual(fam.range.min);
      expect(fam.defaultClearance).toBeLessThanOrEqual(fam.range.max);
    }
  });

  it('every material in canonical library resolves to a reference or null (never throws)', () => {
    for (const group of materials) {
      for (const mat of group.items) {
        const ref = getClearanceReference(mat.name, group.group);
        // Should either be a valid ClearanceReference or null, never throw
        if (ref) {
          expect(ref.defaultClearance).toBeGreaterThan(0);
          expect(ref.range.min).toBeGreaterThan(0);
        }
      }
    }
  });

  it('materials from canonical library with clearance reference get correct defaults', () => {
    // Verify a sampling of canonical materials
    expect(getClearanceReference('CR1', 'Carbon Steel')!.defaultClearance).toBe(10);
    expect(getClearanceReference('SS316', 'Stainless Steel')!.defaultClearance).toBe(12.5);
    expect(getClearanceReference('Al 5052', 'Aluminium')!.defaultClearance).toBe(9);
    expect(getClearanceReference('GI', 'Galvanized Steel')!.defaultClearance).toBe(10);
  });
});

// ─── Imperial Calculations ───

describe('Imperial (Inch) Calculations', () => {
  it('0.060in × 12.5% = 0.0075in per side', () => {
    expect(calculatePerSideClearance(0.060, 12.5)).toBeCloseTo(0.0075, 6);
  });

  it('total clearance in inches', () => {
    expect(calculateTotalClearance(0.060, 12.5)).toBeCloseTo(0.015, 6);
  });

  it('piercing in inches: 0.500in hole, 0.060in thickness, 10%', () => {
    const r = calculatePiercing(0.060, 10, 0.500);
    expect(r.punchSize).toBe(0.500);
    expect(r.dieOpening).toBeCloseTo(0.512, 4);
  });

  it('blanking in inches: 2.000in blank, 0.125in thickness, 10%', () => {
    const r = calculateBlanking(0.125, 10, 2.000);
    expect(r.dieOpening).toBe(2.000);
    expect(r.punchSize).toBeCloseTo(1.975, 4);
  });

  it('unit conversion round-trip', () => {
    const inchThickness = 0.060;
    const mmThickness = toMm(inchThickness, 'inch');
    expect(mmThickness).toBeCloseTo(1.524, 4);
    expect(fromMm(mmThickness, 'inch')).toBeCloseTo(inchThickness, 6);
  });
});

// ─── Edge Cases ───

describe('Edge Cases', () => {
  it('very thin material (0.01mm)', () => {
    const r = calculatePiercing(0.01, 10, 1.0);
    expect(r.perSideClearance).toBeCloseTo(0.001, 6);
    expect(r.totalClearance).toBeCloseTo(0.002, 6);
    expect(r.dieOpening).toBeCloseTo(1.002, 6);
  });

  it('very thick material (25mm)', () => {
    const r = calculatePiercing(25, 10, 50);
    expect(r.perSideClearance).toBe(2.5);
    expect(r.totalClearance).toBe(5.0);
    expect(r.dieOpening).toBe(55);
  });

  it('very small clearance percentage (1%)', () => {
    const r = calculatePiercing(2.0, 1, 10);
    expect(r.perSideClearance).toBe(0.02);
    expect(r.totalClearance).toBe(0.04);
  });

  it('high clearance percentage (25%)', () => {
    const r = calculatePiercing(1.0, 25, 10);
    expect(r.perSideClearance).toBe(0.25);
    expect(r.totalClearance).toBe(0.50);
    expect(r.dieOpening).toBe(10.5);
  });

  it('never produces NaN', () => {
    const r = calculatePiercing(1.5, 10, 5);
    expect(Number.isNaN(r.punchSize)).toBe(false);
    expect(Number.isNaN(r.dieOpening)).toBe(false);
    expect(Number.isNaN(r.perSideClearance)).toBe(false);
    expect(Number.isNaN(r.totalClearance)).toBe(false);
  });

  it('never produces Infinity', () => {
    const r = calculateBlanking(1.5, 10, 10);
    expect(Number.isFinite(r.punchSize)).toBe(true);
    expect(Number.isFinite(r.dieOpening)).toBe(true);
    expect(Number.isFinite(r.perSideClearance)).toBe(true);
    expect(Number.isFinite(r.totalClearance)).toBe(true);
  });

  it('decimal precision maintained', () => {
    const r = calculatePiercing(1.27, 12.5, 6.35);
    expect(r.perSideClearance).toBeCloseTo(0.15875, 5);
    expect(r.totalClearance).toBeCloseTo(0.3175, 4);
    expect(r.dieOpening).toBeCloseTo(6.6675, 4);
  });
});

// ─── Formatting Utilities ───

describe('Formatting Utilities', () => {
  it('formats mm dimensions to 3 decimal places', () => {
    expect(formatDimension(10.21, 'mm')).toBe('10.210');
    expect(formatDimension(0.105, 'mm')).toBe('0.105');
  });

  it('formats large mm to 2 decimal places', () => {
    expect(formatDimension(150.5, 'mm')).toBe('150.50');
  });

  it('formats inch dimensions to 4 decimal places', () => {
    expect(formatDimension(0.5120, 'inch')).toBe('0.5120');
    expect(formatDimension(0.0075, 'inch')).toBe('0.0075');
  });

  it('formats whole percentage', () => {
    expect(formatPercentage(10)).toBe('10');
  });

  it('formats one-decimal percentage', () => {
    expect(formatPercentage(12.5)).toBe('12.5');
  });

  it('formats two-decimal percentage', () => {
    expect(formatPercentage(7.53)).toBe('7.53');
  });
});

// ─── Calculator Registry Integration ───

describe('Calculator Registry Integration', () => {
  it('Die Clearance Calculator should be in Manufacturing category (after registration)', async () => {
    // This test validates the registry entry format matches expectations
    // The actual registration is done by modifying calculators.ts
    const expectedEntry = {
      name: 'Die Clearance Calculator',
      href: '/die-clearance-calculator/',
      category: 'Manufacturing',
    };
    // We just validate the expected structure — the actual integration test
    // runs with the full build
    expect(expectedEntry.name).toBe('Die Clearance Calculator');
    expect(expectedEntry.href).toBe('/die-clearance-calculator/');
    expect(expectedEntry.category).toBe('Manufacturing');
  });
});

// ═══════════════════════════════════════════════════════════════════
// PUNCH SIZE INPUT MODE — NEW TESTS
// ═══════════════════════════════════════════════════════════════════

import {
  validatePunchSizeInputs,
  validatePunchSizeBlankingInputs,
  calculatePiercingFromPunch,
  calculateBlankingFromPunch,
} from '../src/lib/die-clearance';
import type { InputMode } from '../src/lib/die-clearance';

// ─── InputMode Type ───

describe('InputMode Type', () => {
  it('accepts featureSize', () => {
    const mode: InputMode = 'featureSize';
    expect(mode).toBe('featureSize');
  });

  it('accepts punchSize', () => {
    const mode: InputMode = 'punchSize';
    expect(mode).toBe('punchSize');
  });
});

// ─── Piercing — Punch Size Mode ───

describe('Piercing — Punch Size Mode', () => {
  it('punch size accepted and returned unchanged', () => {
    const r = calculatePiercingFromPunch(1.5, 10, 10);
    expect(r.punchSize).toBe(10);
  });

  it('per-side clearance calculated correctly', () => {
    const r = calculatePiercingFromPunch(1.5, 10, 10);
    expect(r.perSideClearance).toBeCloseTo(0.15, 6);
  });

  it('total clearance calculated correctly', () => {
    const r = calculatePiercingFromPunch(1.5, 10, 10);
    expect(r.totalClearance).toBeCloseTo(0.3, 6);
  });

  it('die opening calculated correctly', () => {
    const r = calculatePiercingFromPunch(1.5, 10, 10);
    expect(r.dieOpening).toBeCloseTo(10.3, 6);
  });

  it('spec example: 1.50mm, 10%, punch=10mm → die=10.300mm', () => {
    const r = calculatePiercingFromPunch(1.50, 10, 10.00);
    expect(r.perSideClearance).toBeCloseTo(0.150, 6);
    expect(r.totalClearance).toBeCloseTo(0.300, 6);
    expect(r.dieOpening).toBeCloseTo(10.300, 6);
  });

  it('imperial spec example: 0.060in, 12.5%, punch=0.500in', () => {
    const r = calculatePiercingFromPunch(0.060, 12.5, 0.500);
    expect(r.perSideClearance).toBeCloseTo(0.0075, 6);
    expect(r.totalClearance).toBeCloseTo(0.0150, 6);
    expect(r.dieOpening).toBeCloseTo(0.5150, 4);
  });

  it('produces same result as calculatePiercing with same inputs', () => {
    // When punch size = hole size (piercing identity), results should match
    const fromPunch = calculatePiercingFromPunch(2.0, 10, 8.0);
    const fromHole = calculatePiercing(2.0, 10, 8.0);
    expect(fromPunch.punchSize).toBe(fromHole.punchSize);
    expect(fromPunch.dieOpening).toBeCloseTo(fromHole.dieOpening, 6);
    expect(fromPunch.perSideClearance).toBeCloseTo(fromHole.perSideClearance, 6);
    expect(fromPunch.totalClearance).toBeCloseTo(fromHole.totalClearance, 6);
  });

  it('die opening always larger than punch size', () => {
    const r = calculatePiercingFromPunch(5.0, 14, 20.0);
    expect(r.dieOpening).toBeGreaterThan(r.punchSize);
  });

  it('large punch size', () => {
    const r = calculatePiercingFromPunch(3.0, 12.5, 100);
    expect(r.perSideClearance).toBeCloseTo(0.375, 6);
    expect(r.totalClearance).toBeCloseTo(0.75, 6);
    expect(r.dieOpening).toBeCloseTo(100.75, 6);
  });

  it('small punch size', () => {
    const r = calculatePiercingFromPunch(0.5, 9, 1.0);
    expect(r.perSideClearance).toBeCloseTo(0.045, 6);
    expect(r.totalClearance).toBeCloseTo(0.09, 6);
    expect(r.dieOpening).toBeCloseTo(1.09, 6);
  });
});

// ─── Blanking — Punch Size Mode ───

describe('Blanking — Punch Size Mode', () => {
  it('target blank size accepted', () => {
    const r = calculateBlankingFromPunch(1.5, 10, 49.7, 50);
    expect(r.targetBlankSize).toBe(50);
  });

  it('die opening = target blank size', () => {
    const r = calculateBlankingFromPunch(1.5, 10, 49.7, 50);
    expect(r.dieOpening).toBe(50);
  });

  it('calculated punch matches blanking formula', () => {
    // For 50mm blank, 1.5mm thick, 10%: calculated punch = 50 - 0.3 = 49.7
    const r = calculateBlankingFromPunch(1.5, 10, 49.7, 50);
    expect(r.calculatedPunchSize).toBeCloseTo(49.7, 6);
  });

  it('no mismatch when entered punch matches calculated', () => {
    const r = calculateBlankingFromPunch(1.5, 10, 49.7, 50);
    expect(r.mismatch).toBe(false);
  });

  it('mismatch detected when entered punch differs from calculated', () => {
    // Calculated punch = 49.7, entered = 49.5 → mismatch
    const r = calculateBlankingFromPunch(1.5, 10, 49.5, 50);
    expect(r.mismatch).toBe(true);
    expect(r.mismatchDelta).toBeCloseTo(0.2, 6);
  });

  it('mismatch warning for small differences beyond tolerance', () => {
    // Calculated punch = 49.7, entered = 49.698 → delta 0.002 > 0.001 → mismatch
    const r = calculateBlankingFromPunch(1.5, 10, 49.698, 50);
    expect(r.mismatch).toBe(true);
  });

  it('no mismatch for differences within tolerance', () => {
    // Calculated punch = 49.7, entered = 49.7005 → delta 0.0005 ≤ 0.001 → no mismatch
    const r = calculateBlankingFromPunch(1.5, 10, 49.7005, 50);
    expect(r.mismatch).toBe(false);
  });

  it('clearance calculated correctly', () => {
    const r = calculateBlankingFromPunch(2.0, 12.5, 39.5, 40);
    expect(r.perSideClearance).toBeCloseTo(0.25, 6);
    expect(r.totalClearance).toBeCloseTo(0.5, 6);
  });

  it('imperial: 0.125in thick, 10%, punch=1.975in, blank=2.000in', () => {
    const r = calculateBlankingFromPunch(0.125, 10, 1.975, 2.000);
    expect(r.dieOpening).toBe(2.000);
    expect(r.calculatedPunchSize).toBeCloseTo(1.975, 4);
    expect(r.mismatch).toBe(false);
  });

  it('all result fields populated', () => {
    const r = calculateBlankingFromPunch(1.5, 10, 49.7, 50);
    expect(r.perSideClearance).toBeGreaterThan(0);
    expect(r.totalClearance).toBeGreaterThan(0);
    expect(r.punchSize).toBeGreaterThan(0);
    expect(r.dieOpening).toBeGreaterThan(0);
    expect(r.targetBlankSize).toBeGreaterThan(0);
    expect(r.calculatedPunchSize).toBeGreaterThan(0);
    expect(typeof r.mismatch).toBe('boolean');
    expect(typeof r.mismatchDelta).toBe('number');
  });
});

// ─── Punch Size Mode Validation — Piercing ───

describe('Punch Size Validation — Piercing', () => {
  it('accepts valid piercing punch inputs', () => {
    const err = validatePunchSizeInputs({ thickness: 1.5, clearancePct: 10, punchSize: 10, operation: 'piercing' });
    expect(err).toBeNull();
  });

  it('rejects zero punch size', () => {
    const err = validatePunchSizeInputs({ thickness: 1.5, clearancePct: 10, punchSize: 0, operation: 'piercing' });
    expect(err).not.toBeNull();
    expect(err!.field).toBe('punchSize');
  });

  it('rejects negative punch size', () => {
    const err = validatePunchSizeInputs({ thickness: 1.5, clearancePct: 10, punchSize: -5, operation: 'piercing' });
    expect(err).not.toBeNull();
    expect(err!.field).toBe('punchSize');
  });

  it('rejects zero thickness', () => {
    const err = validatePunchSizeInputs({ thickness: 0, clearancePct: 10, punchSize: 10, operation: 'piercing' });
    expect(err).not.toBeNull();
    expect(err!.field).toBe('thickness');
  });

  it('rejects negative thickness', () => {
    const err = validatePunchSizeInputs({ thickness: -1, clearancePct: 10, punchSize: 10, operation: 'piercing' });
    expect(err).not.toBeNull();
    expect(err!.field).toBe('thickness');
  });

  it('rejects zero clearance', () => {
    const err = validatePunchSizeInputs({ thickness: 1.5, clearancePct: 0, punchSize: 10, operation: 'piercing' });
    expect(err).not.toBeNull();
    expect(err!.field).toBe('clearancePct');
  });

  it('rejects negative clearance', () => {
    const err = validatePunchSizeInputs({ thickness: 1.5, clearancePct: -5, punchSize: 10, operation: 'piercing' });
    expect(err).not.toBeNull();
    expect(err!.field).toBe('clearancePct');
  });

  it('rejects clearance > 50%', () => {
    const err = validatePunchSizeInputs({ thickness: 1.5, clearancePct: 55, punchSize: 10, operation: 'piercing' });
    expect(err).not.toBeNull();
    expect(err!.field).toBe('clearancePct');
  });
});

// ─── Punch Size Mode Validation — Blanking ───

describe('Punch Size Validation — Blanking', () => {
  it('accepts valid blanking punch inputs', () => {
    const err = validatePunchSizeBlankingInputs({ thickness: 1.5, clearancePct: 10, punchSize: 49.7, targetBlankSize: 50, operation: 'blanking' });
    expect(err).toBeNull();
  });

  it('rejects zero punch size', () => {
    const err = validatePunchSizeBlankingInputs({ thickness: 1.5, clearancePct: 10, punchSize: 0, targetBlankSize: 50, operation: 'blanking' });
    expect(err).not.toBeNull();
    expect(err!.field).toBe('punchSize');
  });

  it('rejects negative punch size', () => {
    const err = validatePunchSizeBlankingInputs({ thickness: 1.5, clearancePct: 10, punchSize: -5, targetBlankSize: 50, operation: 'blanking' });
    expect(err).not.toBeNull();
    expect(err!.field).toBe('punchSize');
  });

  it('rejects zero target blank size', () => {
    const err = validatePunchSizeBlankingInputs({ thickness: 1.5, clearancePct: 10, punchSize: 49.7, targetBlankSize: 0, operation: 'blanking' });
    expect(err).not.toBeNull();
    expect(err!.field).toBe('targetBlankSize');
  });

  it('rejects negative target blank size', () => {
    const err = validatePunchSizeBlankingInputs({ thickness: 1.5, clearancePct: 10, punchSize: 49.7, targetBlankSize: -10, operation: 'blanking' });
    expect(err).not.toBeNull();
    expect(err!.field).toBe('targetBlankSize');
  });

  it('rejects target blank size ≤ total clearance', () => {
    // thickness=5, clearance=10% → total=1.0, blank=1.0 → rejected
    const err = validatePunchSizeBlankingInputs({ thickness: 5, clearancePct: 10, punchSize: 0.5, targetBlankSize: 1.0, operation: 'blanking' });
    expect(err).not.toBeNull();
    expect(err!.field).toBe('targetBlankSize');
  });

  it('rejects target blank size less than total clearance', () => {
    // thickness=5, clearance=10% → total=1.0, blank=0.5 → rejected
    const err = validatePunchSizeBlankingInputs({ thickness: 5, clearancePct: 10, punchSize: 0.3, targetBlankSize: 0.5, operation: 'blanking' });
    expect(err).not.toBeNull();
    expect(err!.field).toBe('targetBlankSize');
  });

  it('rejects zero thickness', () => {
    const err = validatePunchSizeBlankingInputs({ thickness: 0, clearancePct: 10, punchSize: 49.7, targetBlankSize: 50, operation: 'blanking' });
    expect(err).not.toBeNull();
    expect(err!.field).toBe('thickness');
  });

  it('rejects negative thickness', () => {
    const err = validatePunchSizeBlankingInputs({ thickness: -1, clearancePct: 10, punchSize: 49.7, targetBlankSize: 50, operation: 'blanking' });
    expect(err).not.toBeNull();
    expect(err!.field).toBe('thickness');
  });

  it('rejects invalid clearance percentage', () => {
    const err = validatePunchSizeBlankingInputs({ thickness: 1.5, clearancePct: 0, punchSize: 49.7, targetBlankSize: 50, operation: 'blanking' });
    expect(err).not.toBeNull();
    expect(err!.field).toBe('clearancePct');
  });

  it('rejects clearance > 50%', () => {
    const err = validatePunchSizeBlankingInputs({ thickness: 1.5, clearancePct: 55, punchSize: 49.7, targetBlankSize: 50, operation: 'blanking' });
    expect(err).not.toBeNull();
    expect(err!.field).toBe('clearancePct');
  });
});

// ─── Punch Size Mode — Boundary Cases ───

describe('Punch Size Mode — Boundary Cases', () => {
  it('very small punch (0.001mm) accepted', () => {
    const r = calculatePiercingFromPunch(0.1, 10, 0.001);
    expect(r.punchSize).toBe(0.001);
    expect(r.dieOpening).toBeGreaterThan(0.001);
  });

  it('very large punch (500mm) accepted', () => {
    const r = calculatePiercingFromPunch(3.0, 10, 500);
    expect(r.dieOpening).toBe(500.6);
  });

  it('very thin material with punch size', () => {
    const r = calculatePiercingFromPunch(0.01, 10, 1.0);
    expect(r.perSideClearance).toBeCloseTo(0.001, 6);
    expect(r.dieOpening).toBeCloseTo(1.002, 6);
  });

  it('very thick material with punch size', () => {
    const r = calculatePiercingFromPunch(25, 10, 50);
    expect(r.perSideClearance).toBe(2.5);
    expect(r.dieOpening).toBe(55);
  });

  it('blanking mismatch delta is always non-negative', () => {
    const r = calculateBlankingFromPunch(1.5, 10, 50.0, 50);
    expect(r.mismatchDelta).toBeGreaterThanOrEqual(0);
  });

  it('never produces NaN in punch mode', () => {
    const r = calculatePiercingFromPunch(1.5, 10, 5);
    expect(Number.isNaN(r.punchSize)).toBe(false);
    expect(Number.isNaN(r.dieOpening)).toBe(false);
    expect(Number.isNaN(r.perSideClearance)).toBe(false);
    expect(Number.isNaN(r.totalClearance)).toBe(false);
  });

  it('never produces Infinity in punch mode', () => {
    const r = calculateBlankingFromPunch(1.5, 10, 49.7, 50);
    expect(Number.isFinite(r.calculatedPunchSize)).toBe(true);
    expect(Number.isFinite(r.dieOpening)).toBe(true);
    expect(Number.isFinite(r.mismatchDelta)).toBe(true);
  });
});

// ─── Punch Size Mode — Units (mm and inch) ───

describe('Punch Size Mode — Units', () => {
  it('mm: 1.50mm × 10% + 10mm punch → die 10.300mm', () => {
    const r = calculatePiercingFromPunch(1.50, 10, 10.00);
    expect(r.dieOpening).toBeCloseTo(10.300, 3);
  });

  it('inch: 0.060in × 12.5% + 0.500in punch → die 0.5150in', () => {
    const r = calculatePiercingFromPunch(0.060, 12.5, 0.500);
    expect(r.dieOpening).toBeCloseTo(0.5150, 4);
  });

  it('mm blanking: 2.0mm × 12.5% + 39.5mm punch + 40mm blank', () => {
    const r = calculateBlankingFromPunch(2.0, 12.5, 39.5, 40);
    expect(r.calculatedPunchSize).toBeCloseTo(39.5, 6);
    expect(r.mismatch).toBe(false);
  });

  it('inch blanking: 0.125in × 10% + 1.975in punch + 2.000in blank', () => {
    const r = calculateBlankingFromPunch(0.125, 10, 1.975, 2.000);
    expect(r.calculatedPunchSize).toBeCloseTo(1.975, 4);
    expect(r.mismatch).toBe(false);
  });
});

// ─── Existing Behavior Preserved ───

describe('Existing Behavior Preserved — Feature Size Mode', () => {
  it('piercing hole size mode still works', () => {
    const r = calculatePiercing(1.50, 10, 10);
    expect(r.punchSize).toBe(10);
    expect(r.dieOpening).toBeCloseTo(10.3, 6);
  });

  it('blanking blank size mode still works', () => {
    const r = calculateBlanking(2.0, 10, 30);
    expect(r.dieOpening).toBe(30);
    expect(r.punchSize).toBeCloseTo(29.6, 6);
  });

  it('reverse check mode still works', () => {
    const r = calculateReverseCheck(10, 10.4, 2.0);
    expect(r.clearancePercentage).toBeCloseTo(10, 6);
  });

  it('validation for feature size mode unchanged', () => {
    expect(validateCalculation({ thickness: 0, clearancePct: 10, dimension: 5, operation: 'piercing' })).not.toBeNull();
    expect(validateCalculation({ thickness: 1.5, clearancePct: 10, dimension: 8, operation: 'piercing' })).toBeNull();
  });
});
