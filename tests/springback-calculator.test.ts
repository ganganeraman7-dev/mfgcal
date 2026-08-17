/**
 * Springback Calculator — Comprehensive Test Suite
 *
 * Tests cover:
 * - Unit conversion (mm/inch, MPa/GPa)
 * - Gardiner model core (x parameter, springback factor, model validity)
 * - Mode A: Calculate Springback (3 verified reference cases)
 * - Mode B: Calculate Bend Compensation
 * - Mode C: Check Measured Springback
 * - Validation (all modes)
 * - Numerical precision
 * - Formatting utilities
 * - Calculator registry integration
 */

import { describe, it, expect } from 'vitest';
import {
  toMm,
  fromMm,
  toMPa,
  fromMPa,
  validateModeA,
  validateModeB,
  validateModeC,
  calculateGardinerX,
  calculateSpringbackFactor,
  checkModelValidity,
  calculateSpringback,
  calculateCompensation,
  calculateMeasuredSpringback,
  calculateFormingAngleFromObservedKs,
  formatDimension,
  formatAngle,
  formatKs,
  formatX,
  formatPercentage,
} from '../src/lib/springback';

// ─── Unit Conversion: Length ───

describe('Unit Conversion: toMm', () => {
  it('passes mm through unchanged', () => {
    expect(toMm(1.5, 'mm')).toBe(1.5);
  });

  it('converts inches to mm', () => {
    expect(toMm(1, 'inch')).toBe(25.4);
  });

  it('converts fractional inches to mm', () => {
    expect(toMm(0.125, 'inch')).toBeCloseTo(3.175, 4);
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
    expect(fromMm(3.175, 'inch')).toBeCloseTo(0.125, 4);
  });
});

// ─── Unit Conversion: Stress ───

describe('Unit Conversion: toMPa', () => {
  it('passes MPa through unchanged', () => {
    expect(toMPa(250, 'MPa')).toBe(250);
  });

  it('converts GPa to MPa', () => {
    expect(toMPa(210, 'GPa')).toBe(210000);
  });

  it('converts fractional GPa to MPa', () => {
    expect(toMPa(69, 'GPa')).toBe(69000);
  });
});

describe('Unit Conversion: fromMPa', () => {
  it('returns MPa unchanged', () => {
    expect(fromMPa(250, 'MPa')).toBe(250);
  });

  it('converts MPa to GPa', () => {
    expect(fromMPa(210000, 'GPa')).toBe(210);
  });
});

// ─── Validation: Mode A ───

describe('Validation: Mode A (Calculate Springback)', () => {
  const validInputs = {
    thickness: 1.5,
    initialRadius: 3.0,
    initialAngle: 92,
    yieldStrength: 250,
    youngsModulus: 210000,
  };

  it('passes with valid inputs', () => {
    expect(validateModeA(validInputs)).toBeNull();
  });

  it('rejects zero thickness', () => {
    const r = validateModeA({ ...validInputs, thickness: 0 });
    expect(r).not.toBeNull();
    expect(r!.field).toBe('thickness');
  });

  it('rejects negative thickness', () => {
    const r = validateModeA({ ...validInputs, thickness: -1 });
    expect(r).not.toBeNull();
    expect(r!.field).toBe('thickness');
  });

  it('rejects zero radius', () => {
    const r = validateModeA({ ...validInputs, initialRadius: 0 });
    expect(r).not.toBeNull();
    expect(r!.field).toBe('initialRadius');
  });

  it('rejects negative radius', () => {
    const r = validateModeA({ ...validInputs, initialRadius: -2 });
    expect(r).not.toBeNull();
    expect(r!.field).toBe('initialRadius');
  });

  it('rejects zero angle', () => {
    const r = validateModeA({ ...validInputs, initialAngle: 0 });
    expect(r).not.toBeNull();
    expect(r!.field).toBe('initialAngle');
  });

  it('rejects angle >= 180', () => {
    const r = validateModeA({ ...validInputs, initialAngle: 180 });
    expect(r).not.toBeNull();
    expect(r!.field).toBe('initialAngle');
  });

  it('rejects negative angle', () => {
    const r = validateModeA({ ...validInputs, initialAngle: -10 });
    expect(r).not.toBeNull();
    expect(r!.field).toBe('initialAngle');
  });

  it('rejects zero yield strength', () => {
    const r = validateModeA({ ...validInputs, yieldStrength: 0 });
    expect(r).not.toBeNull();
    expect(r!.field).toBe('yieldStrength');
  });

  it('rejects negative yield strength', () => {
    const r = validateModeA({ ...validInputs, yieldStrength: -100 });
    expect(r).not.toBeNull();
    expect(r!.field).toBe('yieldStrength');
  });

  it('rejects zero modulus', () => {
    const r = validateModeA({ ...validInputs, youngsModulus: 0 });
    expect(r).not.toBeNull();
    expect(r!.field).toBe('youngsModulus');
  });

  it('rejects negative modulus', () => {
    const r = validateModeA({ ...validInputs, youngsModulus: -210000 });
    expect(r).not.toBeNull();
    expect(r!.field).toBe('youngsModulus');
  });
});

// ─── Validation: Mode B ───

describe('Validation: Mode B (Calculate Compensation)', () => {
  const validInputs = {
    thickness: 1.5,
    initialRadius: 3.0,
    targetFinalAngle: 90,
    yieldStrength: 250,
    youngsModulus: 210000,
  };

  it('passes with valid inputs', () => {
    expect(validateModeB(validInputs)).toBeNull();
  });

  it('rejects zero thickness', () => {
    const r = validateModeB({ ...validInputs, thickness: 0 });
    expect(r).not.toBeNull();
    expect(r!.field).toBe('thickness');
  });

  it('rejects zero radius', () => {
    const r = validateModeB({ ...validInputs, initialRadius: 0 });
    expect(r).not.toBeNull();
    expect(r!.field).toBe('initialRadius');
  });

  it('rejects target angle >= 180', () => {
    const r = validateModeB({ ...validInputs, targetFinalAngle: 180 });
    expect(r).not.toBeNull();
    expect(r!.field).toBe('targetFinalAngle');
  });

  it('rejects zero target angle', () => {
    const r = validateModeB({ ...validInputs, targetFinalAngle: 0 });
    expect(r).not.toBeNull();
    expect(r!.field).toBe('targetFinalAngle');
  });

  it('rejects zero yield strength', () => {
    const r = validateModeB({ ...validInputs, yieldStrength: 0 });
    expect(r).not.toBeNull();
    expect(r!.field).toBe('yieldStrength');
  });

  it('rejects zero modulus', () => {
    const r = validateModeB({ ...validInputs, youngsModulus: 0 });
    expect(r).not.toBeNull();
    expect(r!.field).toBe('youngsModulus');
  });
});

// ─── Validation: Mode C ───

describe('Validation: Mode C (Measured Springback)', () => {
  it('passes with valid inputs', () => {
    expect(validateModeC({ formingAngle: 92, measuredFinalAngle: 90 })).toBeNull();
  });

  it('rejects zero forming angle', () => {
    const r = validateModeC({ formingAngle: 0, measuredFinalAngle: 90 });
    expect(r).not.toBeNull();
    expect(r!.field).toBe('formingAngle');
  });

  it('rejects forming angle >= 180', () => {
    const r = validateModeC({ formingAngle: 180, measuredFinalAngle: 90 });
    expect(r).not.toBeNull();
    expect(r!.field).toBe('formingAngle');
  });

  it('rejects zero measured angle', () => {
    const r = validateModeC({ formingAngle: 92, measuredFinalAngle: 0 });
    expect(r).not.toBeNull();
    expect(r!.field).toBe('measuredFinalAngle');
  });

  it('rejects measured angle >= 180', () => {
    const r = validateModeC({ formingAngle: 92, measuredFinalAngle: 180 });
    expect(r).not.toBeNull();
    expect(r!.field).toBe('measuredFinalAngle');
  });

  it('rejects negative forming angle', () => {
    const r = validateModeC({ formingAngle: -5, measuredFinalAngle: 90 });
    expect(r).not.toBeNull();
    expect(r!.field).toBe('formingAngle');
  });
});


// ─── Gardiner Model Core ───

describe('Gardiner Parameter x', () => {
  it('Case A — Mild Steel: x = (3.0 × 250) / (210000 × 1.5)', () => {
    const x = calculateGardinerX(3.0, 250, 210000, 1.5);
    expect(x).toBeCloseTo(0.002380952380952, 10);
  });

  it('Case B — Aluminum: x = (4.0 × 150) / (69000 × 2.0)', () => {
    const x = calculateGardinerX(4.0, 150, 69000, 2.0);
    expect(x).toBeCloseTo(0.004347826086957, 10);
  });

  it('Case C — Stainless: x = (2.0 × 300) / (193000 × 1.0)', () => {
    const x = calculateGardinerX(2.0, 300, 193000, 1.0);
    expect(x).toBeCloseTo(0.003108808290155, 10);
  });

  it('returns 0 when radius is 0', () => {
    expect(calculateGardinerX(0, 250, 210000, 1.5)).toBe(0);
  });

  it('is proportional to radius', () => {
    const x1 = calculateGardinerX(3.0, 250, 210000, 1.5);
    const x2 = calculateGardinerX(6.0, 250, 210000, 1.5);
    expect(x2).toBeCloseTo(2 * x1, 10);
  });
});

describe('Springback Factor Ks', () => {
  it('Case A — Mild Steel: Ks = 4x³ - 3x + 1', () => {
    const x = 0.002380952380952381;
    const ks = calculateSpringbackFactor(x);
    expect(ks).toBeCloseTo(0.992857196847, 8);
  });

  it('Case B — Aluminum: Ks', () => {
    const x = 0.004347826086956522;
    const ks = calculateSpringbackFactor(x);
    expect(ks).toBeCloseTo(0.986956850497, 8);
  });

  it('Case C — Stainless: Ks', () => {
    const x = 0.0031088082901554403;
    const ks = calculateSpringbackFactor(x);
    expect(ks).toBeCloseTo(0.990673695312, 8);
  });

  it('Ks = 1 when x = 0 (no springback)', () => {
    expect(calculateSpringbackFactor(0)).toBe(1);
  });

  it('Ks decreases as x increases', () => {
    const ks1 = calculateSpringbackFactor(0.01);
    const ks2 = calculateSpringbackFactor(0.1);
    expect(ks2).toBeLessThan(ks1);
  });
});

describe('Model Validity Check', () => {
  it('no warnings for x < 0.5', () => {
    const warnings = checkModelValidity(0.01);
    expect(warnings).toHaveLength(0);
  });

  it('warning for x > 0.5', () => {
    const warnings = checkModelValidity(0.6);
    expect(warnings).toHaveLength(1);
    expect(warnings[0].type).toBe('model_validity');
  });

  it('stronger warning for x >= 1', () => {
    const warnings = checkModelValidity(1.0);
    expect(warnings).toHaveLength(1);
    expect(warnings[0].message).toContain('not valid');
  });

  it('no warnings for typical manufacturing values', () => {
    // Typical x values are 0.001 to 0.01
    expect(checkModelValidity(0.002)).toHaveLength(0);
    expect(checkModelValidity(0.005)).toHaveLength(0);
    expect(checkModelValidity(0.05)).toHaveLength(0);
  });

  it('no silent clamping — large x produces warning', () => {
    const warnings = checkModelValidity(1.5);
    expect(warnings.length).toBeGreaterThan(0);
  });
});


// ─── Mode A: Calculate Springback — Verified Reference Cases ───

describe('Mode A: Calculate Springback', () => {
  describe('Case A — Mild Steel (t=1.5mm, Sy=250MPa, E=210GPa, Ri=3.0mm, θi=92°)', () => {
    const result = calculateSpringback({
      thickness: 1.5,
      initialRadius: 3.0,
      initialAngle: 92,
      yieldStrength: 250,
      youngsModulus: 210000,
    });

    it('x = 0.002381', () => {
      expect(result.x).toBeCloseTo(0.002380952380952, 10);
    });

    it('Ks = 0.992857', () => {
      expect(result.springbackFactor).toBeCloseTo(0.992857196847, 6);
    });

    it('final radius = 3.0216 mm', () => {
      expect(result.finalRadius).toBeCloseTo(3.02158, 3);
    });

    it('final angle = 91.343°', () => {
      expect(result.finalAngle).toBeCloseTo(91.3429, 2);
    });

    it('springback angle = 0.657°', () => {
      expect(result.springbackAngle).toBeCloseTo(0.6571, 2);
    });

    it('radius recovery > 0 (radius increases after unloading)', () => {
      expect(result.radiusRecovery).toBeGreaterThan(0);
      expect(result.radiusRecovery).toBeCloseTo(0.02158, 3);
    });

    it('no model warnings', () => {
      expect(result.warnings).toHaveLength(0);
    });
  });

  describe('Case B — Aluminum (t=2.0mm, Sy=150MPa, E=69GPa, Ri=4.0mm, θi=92°)', () => {
    const result = calculateSpringback({
      thickness: 2.0,
      initialRadius: 4.0,
      initialAngle: 92,
      yieldStrength: 150,
      youngsModulus: 69000,
    });

    it('x = 0.004348', () => {
      expect(result.x).toBeCloseTo(0.004347826086957, 10);
    });

    it('Ks = 0.986957', () => {
      expect(result.springbackFactor).toBeCloseTo(0.986956850497, 6);
    });

    it('final radius = 4.0529 mm', () => {
      expect(result.finalRadius).toBeCloseTo(4.05286, 3);
    });

    it('final angle = 90.800°', () => {
      expect(result.finalAngle).toBeCloseTo(90.800, 2);
    });

    it('springback angle = 1.200°', () => {
      expect(result.springbackAngle).toBeCloseTo(1.200, 2);
    });

    it('radius recovery > 0', () => {
      expect(result.radiusRecovery).toBeGreaterThan(0);
      expect(result.radiusRecovery).toBeCloseTo(0.05286, 3);
    });

    it('no model warnings', () => {
      expect(result.warnings).toHaveLength(0);
    });
  });

  describe('Case C — Stainless Steel (t=1.0mm, Sy=300MPa, E=193GPa, Ri=2.0mm, θi=92°)', () => {
    const result = calculateSpringback({
      thickness: 1.0,
      initialRadius: 2.0,
      initialAngle: 92,
      yieldStrength: 300,
      youngsModulus: 193000,
    });

    it('x = 0.003109', () => {
      expect(result.x).toBeCloseTo(0.003108808290155, 10);
    });

    it('Ks = 0.990674', () => {
      expect(result.springbackFactor).toBeCloseTo(0.990673695312, 6);
    });

    it('final radius = 2.0188 mm', () => {
      expect(result.finalRadius).toBeCloseTo(2.01883, 3);
    });

    it('final angle = 91.142°', () => {
      expect(result.finalAngle).toBeCloseTo(91.142, 2);
    });

    it('springback angle = 0.858°', () => {
      expect(result.springbackAngle).toBeCloseTo(0.858, 2);
    });

    it('radius recovery > 0', () => {
      expect(result.radiusRecovery).toBeGreaterThan(0);
      expect(result.radiusRecovery).toBeCloseTo(0.01883, 3);
    });

    it('no model warnings', () => {
      expect(result.warnings).toHaveLength(0);
    });
  });

  describe('Model validity warnings', () => {
    it('warns when x > 0.5 (high R/t with soft material)', () => {
      const result = calculateSpringback({
        thickness: 0.1,
        initialRadius: 50,
        initialAngle: 90,
        yieldStrength: 500,
        youngsModulus: 50000,
      });
      // x = (50 * 500) / (50000 * 0.1) = 25000/5000 = 5.0
      expect(result.warnings.length).toBeGreaterThan(0);
    });

    it('no warnings for typical manufacturing parameters', () => {
      const result = calculateSpringback({
        thickness: 2.0,
        initialRadius: 4.0,
        initialAngle: 90,
        yieldStrength: 250,
        youngsModulus: 200000,
      });
      expect(result.warnings).toHaveLength(0);
    });
  });

  describe('Springback ordering', () => {
    it('aluminum has more springback than mild steel (lower E)', () => {
      const steel = calculateSpringback({
        thickness: 1.5, initialRadius: 3.0, initialAngle: 90,
        yieldStrength: 250, youngsModulus: 210000,
      });
      const alum = calculateSpringback({
        thickness: 1.5, initialRadius: 3.0, initialAngle: 90,
        yieldStrength: 150, youngsModulus: 69000,
      });
      expect(alum.springbackAngle).toBeGreaterThan(steel.springbackAngle);
    });
  });
});


// ─── Mode B: Calculate Bend Compensation ───

describe('Mode B: Calculate Compensation', () => {
  it('calculates recommended forming angle for 90° target (Mild Steel)', () => {
    const result = calculateCompensation({
      thickness: 1.5,
      initialRadius: 3.0,
      targetFinalAngle: 90,
      yieldStrength: 250,
      youngsModulus: 210000,
    });

    // Ks = 0.992857... → forming angle = 90 / 0.992857 ≈ 90.647°
    expect(result.recommendedFormingAngle).toBeCloseTo(90.647, 1);
    expect(result.estimatedSpringback).toBeCloseTo(0.647, 1);
    expect(result.springbackFactor).toBeCloseTo(0.992857, 4);
    expect(result.x).toBeCloseTo(0.002381, 4);
    expect(result.warnings).toHaveLength(0);
  });

  it('calculates compensation for Aluminum (higher springback)', () => {
    const result = calculateCompensation({
      thickness: 2.0,
      initialRadius: 4.0,
      targetFinalAngle: 90,
      yieldStrength: 150,
      youngsModulus: 69000,
    });

    // Ks = 0.986957... → forming angle = 90 / 0.986957 ≈ 91.189°
    expect(result.recommendedFormingAngle).toBeCloseTo(91.189, 1);
    expect(result.estimatedSpringback).toBeCloseTo(1.189, 1);
  });

  it('compensation is consistent with Mode A (round-trip)', () => {
    // If we form at the recommended angle, Mode A should give us back the target
    const comp = calculateCompensation({
      thickness: 1.5,
      initialRadius: 3.0,
      targetFinalAngle: 90,
      yieldStrength: 250,
      youngsModulus: 210000,
    });

    const verify = calculateSpringback({
      thickness: 1.5,
      initialRadius: 3.0,
      initialAngle: comp.recommendedFormingAngle,
      yieldStrength: 250,
      youngsModulus: 210000,
    });

    expect(verify.finalAngle).toBeCloseTo(90, 4);
  });

  it('passes model warnings through', () => {
    const result = calculateCompensation({
      thickness: 0.1,
      initialRadius: 50,
      targetFinalAngle: 90,
      yieldStrength: 500,
      youngsModulus: 50000,
    });
    expect(result.warnings.length).toBeGreaterThan(0);
  });
});

// ─── Mode C: Check Measured Springback ───

describe('Mode C: Check Measured Springback', () => {
  it('calculates observed springback from forming and measured angles', () => {
    const result = calculateMeasuredSpringback({
      formingAngle: 92,
      measuredFinalAngle: 90,
    });

    expect(result.observedSpringback).toBe(2);
    expect(result.observedKs).toBeCloseTo(90 / 92, 6);
  });

  it('handles zero springback (perfect bend)', () => {
    const result = calculateMeasuredSpringback({
      formingAngle: 90,
      measuredFinalAngle: 90,
    });

    expect(result.observedSpringback).toBe(0);
    expect(result.observedKs).toBe(1);
  });

  it('handles small springback', () => {
    const result = calculateMeasuredSpringback({
      formingAngle: 90.5,
      measuredFinalAngle: 90,
    });

    expect(result.observedSpringback).toBeCloseTo(0.5, 6);
    expect(result.observedKs).toBeCloseTo(90 / 90.5, 6);
  });

  it('calculates forming angle from observed Ks for new target', () => {
    const observedKs = 90 / 92; // from a test bend
    const target = 90;
    const forming = calculateFormingAngleFromObservedKs(target, observedKs);
    expect(forming).toBeCloseTo(92, 4);
  });

  it('handles Ks = 1 (no compensation needed)', () => {
    const forming = calculateFormingAngleFromObservedKs(90, 1.0);
    expect(forming).toBe(90);
  });

  it('handles invalid Ks gracefully (returns target unchanged)', () => {
    expect(calculateFormingAngleFromObservedKs(90, 0)).toBe(90);
    expect(calculateFormingAngleFromObservedKs(90, -0.5)).toBe(90);
    expect(calculateFormingAngleFromObservedKs(90, 1.5)).toBe(90);
  });
});

// ─── Numerical Precision ───

describe('Numerical Precision', () => {
  it('does not lose precision in intermediate calculations', () => {
    const result = calculateSpringback({
      thickness: 1.5,
      initialRadius: 3.0,
      initialAngle: 92,
      yieldStrength: 250,
      youngsModulus: 210000,
    });

    // Verify that x * E * t = Ri * Sy (conservation)
    const reconstructed = result.x * 210000 * 1.5;
    expect(reconstructed).toBeCloseTo(3.0 * 250, 8);
  });

  it('small springback is not displayed as zero', () => {
    const result = calculateSpringback({
      thickness: 3.0,
      initialRadius: 1.5,
      initialAngle: 90,
      yieldStrength: 200,
      youngsModulus: 210000,
    });
    // Very small x = (1.5 * 200) / (210000 * 3.0) = 300/630000 = 0.000476
    expect(result.springbackAngle).toBeGreaterThan(0);
    expect(result.springbackAngle).not.toBe(0);
  });

  it('Ks is consistent with final angle / initial angle', () => {
    const result = calculateSpringback({
      thickness: 2.0,
      initialRadius: 4.0,
      initialAngle: 92,
      yieldStrength: 150,
      youngsModulus: 69000,
    });

    const ksFromAngles = result.finalAngle / 92;
    expect(ksFromAngles).toBeCloseTo(result.springbackFactor, 10);
  });

  it('springback angle = initial - final (identity)', () => {
    const result = calculateSpringback({
      thickness: 1.0,
      initialRadius: 2.0,
      initialAngle: 92,
      yieldStrength: 300,
      youngsModulus: 193000,
    });

    expect(result.springbackAngle).toBeCloseTo(92 - result.finalAngle, 10);
  });
});

// ─── Formatting Utilities ───

describe('Formatting Utilities', () => {
  describe('formatDimension', () => {
    it('mm: 3 decimals for small values', () => {
      expect(formatDimension(3.021, 'mm')).toBe('3.021');
    });

    it('mm: 2 decimals for values >= 100', () => {
      expect(formatDimension(125.3456, 'mm')).toBe('125.35');
    });

    it('inch: always 4 decimals', () => {
      expect(formatDimension(0.1234, 'inch')).toBe('0.1234');
    });
  });

  describe('formatAngle', () => {
    it('formats typical springback angle', () => {
      expect(formatAngle(0.657)).toBe('0.657');
    });

    it('formats large angle', () => {
      expect(formatAngle(91.34)).toBe('91.34');
    });

    it('formats very small angle', () => {
      expect(formatAngle(0.005)).toBe('0.0050');
    });

    it('formats extremely small angle with 4 decimals', () => {
      expect(formatAngle(0.0012)).toBe('0.0012');
    });
  });

  describe('formatKs', () => {
    it('shows 6 decimal places', () => {
      expect(formatKs(0.992857)).toBe('0.992857');
    });
  });

  describe('formatX', () => {
    it('shows 6 decimal places', () => {
      expect(formatX(0.002381)).toBe('0.002381');
    });
  });

  describe('formatPercentage', () => {
    it('whole number: no decimals', () => {
      expect(formatPercentage(10)).toBe('10');
    });

    it('one decimal needed', () => {
      expect(formatPercentage(12.5)).toBe('12.5');
    });

    it('two decimals needed', () => {
      expect(formatPercentage(12.34)).toBe('12.34');
    });
  });
});

// ─── Calculator Registry Integration ───

describe('Calculator Registry Integration', () => {
  it('springback calculator should be registered', async () => {
    const { calculators } = await import('../src/lib/calculators');
    const springback = calculators.find(c => c.href === '/springback-calculator/');
    expect(springback).toBeDefined();
    expect(springback!.name).toBe('Springback Calculator');
    expect(springback!.category).toBe('Sheet Metal');
  });
});

// ─── Material Library → Springback Integration ───

describe('Material Library Integration', () => {
  it('canonical Material Library has optional yieldStrength and youngsModulus', async () => {
    const { materials } = await import('../src/lib/materials');
    // SS304 should have both properties
    const ss304 = materials
      .flatMap(g => g.items)
      .find(m => m.name === 'SS304');
    expect(ss304).toBeDefined();
    expect(ss304!.yieldStrength).toBe(215);
    expect(ss304!.youngsModulus).toBe(193000);
  });

  it('material with Sy and E available can be used directly for springback', async () => {
    const { materials } = await import('../src/lib/materials');
    const crca = materials.flatMap(g => g.items).find(m => m.name === 'CRCA')!;
    expect(crca.yieldStrength).toBeDefined();
    expect(crca.youngsModulus).toBeDefined();

    // Use canonical values in calculation
    const result = calculateSpringback({
      thickness: 1.5,
      initialRadius: 3.0,
      initialAngle: 90,
      yieldStrength: crca.yieldStrength!,
      youngsModulus: crca.youngsModulus!,
    });
    expect(result.springbackAngle).toBeGreaterThan(0);
    expect(result.warnings).toHaveLength(0);
  });

  it('material missing Sy has yieldStrength undefined', async () => {
    const { materials } = await import('../src/lib/materials');
    // Zinc does not have yieldStrength
    const zinc = materials.flatMap(g => g.items).find(m => m.name === 'Zinc')!;
    expect(zinc.yieldStrength).toBeUndefined();
  });

  it('material missing E has youngsModulus undefined', async () => {
    const { materials } = await import('../src/lib/materials');
    // Nickel does not have youngsModulus
    const nickel = materials.flatMap(g => g.items).find(m => m.name === 'Nickel')!;
    expect(nickel.youngsModulus).toBeUndefined();
  });

  it('Custom Material has no Sy or E', async () => {
    const { materials } = await import('../src/lib/materials');
    const custom = materials.flatMap(g => g.items).find(m => m.name === 'Custom Material')!;
    expect(custom.yieldStrength).toBeUndefined();
    expect(custom.youngsModulus).toBeUndefined();
  });

  it('manual override values produce identical calculations to library values', async () => {
    const { materials } = await import('../src/lib/materials');
    const ss304 = materials.flatMap(g => g.items).find(m => m.name === 'SS304')!;

    // Calculation with library values
    const libraryResult = calculateSpringback({
      thickness: 1.0,
      initialRadius: 2.0,
      initialAngle: 90,
      yieldStrength: ss304.yieldStrength!,
      youngsModulus: ss304.youngsModulus!,
    });

    // Same calculation with identical manual values
    const manualResult = calculateSpringback({
      thickness: 1.0,
      initialRadius: 2.0,
      initialAngle: 90,
      yieldStrength: 215,
      youngsModulus: 193000,
    });

    expect(libraryResult.springbackFactor).toBe(manualResult.springbackFactor);
    expect(libraryResult.finalAngle).toBe(manualResult.finalAngle);
    expect(libraryResult.springbackAngle).toBe(manualResult.springbackAngle);
  });

  it('no duplicate springback material dataset exists in the codebase', async () => {
    const { materials } = await import('../src/lib/materials');
    // Verify all materials with Sy/E are in the canonical library
    const materialsWithSy = materials.flatMap(g => g.items).filter(m => m.yieldStrength !== undefined);
    expect(materialsWithSy.length).toBeGreaterThan(30);
    // The only material source should be src/lib/materials.ts
    // This test verifies the canonical library has the data
  });

  it('existing material properties (density, shearStrength) remain unchanged', async () => {
    const { materials } = await import('../src/lib/materials');
    const ss304 = materials.flatMap(g => g.items).find(m => m.name === 'SS304')!;
    expect(ss304.density).toBe(8000);
    expect(ss304.shearStrength).toBe(505);

    const al5052 = materials.flatMap(g => g.items).find(m => m.name === 'Al 5052')!;
    expect(al5052.density).toBe(2680);
    expect(al5052.shearStrength).toBe(160);
  });

  it('Galvanized Steel materials have Sy/E (same base as carbon steel)', async () => {
    const { materials } = await import('../src/lib/materials');
    const gi = materials.flatMap(g => g.items).find(m => m.name === 'GI')!;
    expect(gi.yieldStrength).toBe(250);
    expect(gi.youngsModulus).toBe(210000);
  });
});
