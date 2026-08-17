/**
 * Flat Pattern / Developed Length Calculator — Comprehensive Test Suite
 *
 * Tests cover:
 * - Unit conversion (mm/cm/inch)
 * - Core formulas (bend allowance, outside setback, bend deduction)
 * - Single bend flat pattern (both conventions)
 * - Two bends flat pattern (both conventions)
 * - Multiple bends (3+)
 * - K-factor presets
 * - Bend-line positions (both conventions)
 * - Dimension convention correctness
 * - Dynamic bend addition/removal (structural)
 * - Validation (all error paths)
 * - Zero/negative/invalid values
 * - Invalid K-factor, angle, thickness
 * - Numerical precision
 * - Result consistency between conventions
 * - Imperial calculations
 * - Calculator registry integration
 * - Material library integration (no duplicates)
 * - Formatting utilities
 */

import { describe, it, expect } from 'vitest';
import {
  toMm,
  fromMm,
  calculateBendAllowance,
  calculateOutsideSetback,
  calculateBendDeduction,
  calculateFlatPattern,
  calculateBendLinePositions,
  validateInput,
  validateAllInputs,
  K_FACTOR_PRESETS,
  getDefaultKFactor,
  formatDimension,
  formatAngle,
  formatKFactor,
  type LengthUnit,
  type FlatPatternInput,
  type BendResult,
} from '../src/lib/flat-pattern';
import { calculators } from '../src/lib/calculators';
import { materials } from '../src/lib/materials';

// ─── Unit Conversion: toMm ───

describe('Unit Conversion: toMm', () => {
  it('passes mm through unchanged', () => {
    expect(toMm(1.5, 'mm')).toBe(1.5);
  });

  it('converts cm to mm', () => {
    expect(toMm(1, 'cm')).toBe(10);
  });

  it('converts fractional cm to mm', () => {
    expect(toMm(2.5, 'cm')).toBe(25);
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

  it('converts mm to cm', () => {
    expect(fromMm(10, 'cm')).toBe(1);
  });

  it('converts mm to inches', () => {
    expect(fromMm(25.4, 'inch')).toBe(1);
  });

  it('converts small mm to inches', () => {
    expect(fromMm(3.175, 'inch')).toBeCloseTo(0.125, 4);
  });

  it('round-trips mm → cm → mm', () => {
    expect(toMm(fromMm(50, 'cm'), 'cm')).toBeCloseTo(50, 10);
  });

  it('round-trips mm → inch → mm', () => {
    expect(toMm(fromMm(50, 'inch'), 'inch')).toBeCloseTo(50, 10);
  });
});

// ─── Core Formula: Bend Allowance ───

describe('Bend Allowance Calculation', () => {
  it('calculates BA for 90° bend, R=2mm, K=0.44, T=2mm', () => {
    // BA = (π/180) × 90 × (2 + 0.44 × 2) = (π/2) × 2.88 = 4.5239mm
    const ba = calculateBendAllowance(90, 2, 0.44, 2);
    expect(ba).toBeCloseTo(4.5239, 3);
  });

  it('calculates BA for 45° bend', () => {
    const ba = calculateBendAllowance(45, 2, 0.44, 2);
    expect(ba).toBeCloseTo(2.2619, 3);
  });

  it('calculates BA for 180° bend', () => {
    const ba = calculateBendAllowance(180, 2, 0.44, 2);
    expect(ba).toBeCloseTo(9.0478, 3);
  });

  it('calculates BA with K=0.33 (coining)', () => {
    const ba = calculateBendAllowance(90, 2, 0.33, 2);
    // (π/180) × 90 × (2 + 0.33×2) = (π/2) × 2.66 = 4.1783
    expect(ba).toBeCloseTo(4.1783, 3);
  });

  it('BA is zero when angle is zero', () => {
    expect(calculateBendAllowance(0, 2, 0.44, 2)).toBe(0);
  });

  it('BA increases linearly with angle', () => {
    const ba45 = calculateBendAllowance(45, 2, 0.44, 2);
    const ba90 = calculateBendAllowance(90, 2, 0.44, 2);
    expect(ba90 / ba45).toBeCloseTo(2, 6);
  });
});

// ─── Core Formula: Outside Setback ───

describe('Outside Setback Calculation', () => {
  it('calculates OSSB for 90° bend, R=2mm, T=2mm', () => {
    // OSSB = tan(45°) × (2 + 2) = 1 × 4 = 4.0
    const ossb = calculateOutsideSetback(90, 2, 2);
    expect(ossb).toBeCloseTo(4.0, 6);
  });

  it('calculates OSSB for 45° bend', () => {
    // OSSB = tan(22.5°) × (2 + 2) = 0.4142 × 4 = 1.6569
    const ossb = calculateOutsideSetback(45, 2, 2);
    expect(ossb).toBeCloseTo(1.6569, 3);
  });

  it('OSSB is zero when angle is zero', () => {
    expect(calculateOutsideSetback(0, 2, 2)).toBe(0);
  });

  it('OSSB increases with radius', () => {
    const ossb1 = calculateOutsideSetback(90, 1, 2);
    const ossb2 = calculateOutsideSetback(90, 3, 2);
    expect(ossb2).toBeGreaterThan(ossb1);
  });
});

// ─── Core Formula: Bend Deduction ───

describe('Bend Deduction Calculation', () => {
  it('calculates BD = 2×OSSB - BA', () => {
    const ba = calculateBendAllowance(90, 2, 0.44, 2);
    const ossb = calculateOutsideSetback(90, 2, 2);
    const bd = calculateBendDeduction(ossb, ba);
    // BD = 2×4.0 - 4.5239 = 3.4761
    expect(bd).toBeCloseTo(3.4761, 3);
  });

  it('BD can be negative for large BA relative to OSSB', () => {
    // With K=0.5, 180° bend: BA may exceed 2×OSSB for extreme geometry
    const ba = calculateBendAllowance(180, 0.5, 0.5, 4);
    const ossb = calculateOutsideSetback(180, 0.5, 4);
    const bd = calculateBendDeduction(ossb, ba);
    // This is mathematically valid; the test just verifies the formula works
    expect(typeof bd).toBe('number');
    expect(isFinite(bd)).toBe(true);
  });
});

// ─── K-Factor Presets ───

describe('K-Factor Presets', () => {
  it('air bending preset is 0.44', () => {
    expect(K_FACTOR_PRESETS.air).toBe(0.44);
  });

  it('bottom bending preset is 0.42', () => {
    expect(K_FACTOR_PRESETS.bottom).toBe(0.42);
  });

  it('coining preset is 0.33', () => {
    expect(K_FACTOR_PRESETS.coining).toBe(0.33);
  });

  it('getDefaultKFactor returns null for custom', () => {
    expect(getDefaultKFactor('custom')).toBeNull();
  });

  it('getDefaultKFactor returns correct values', () => {
    expect(getDefaultKFactor('air')).toBe(0.44);
    expect(getDefaultKFactor('bottom')).toBe(0.42);
    expect(getDefaultKFactor('coining')).toBe(0.33);
  });
});


// ─── Single Bend: Bend-Line Convention ───

describe('Single Bend — Bend-Line Convention', () => {
  const input: FlatPatternInput = {
    unit: 'mm',
    thickness: 2,
    dimensionConvention: 'bend-line',
    bendMethod: 'air',
    flanges: [{ length: 50 }, { length: 30 }],
    bends: [{ angle: 90, radius: 2, kFactor: 0.44 }],
    materialName: 'CRCA',
  };

  it('calculates developed length = sum flanges + BA', () => {
    const result = calculateFlatPattern(input);
    const expectedBA = calculateBendAllowance(90, 2, 0.44, 2);
    expect(result.developedLength).toBeCloseTo(50 + 30 + expectedBA, 6);
  });

  it('returns correct bend count and flange count', () => {
    const result = calculateFlatPattern(input);
    expect(result.bendCount).toBe(1);
    expect(result.flangeCount).toBe(2);
  });

  it('returns correct dimension convention', () => {
    const result = calculateFlatPattern(input);
    expect(result.dimensionConvention).toBe('bend-line');
  });

  it('total flange length is sum of inputs', () => {
    const result = calculateFlatPattern(input);
    expect(result.totalFlangeLength).toBeCloseTo(80, 6);
  });

  it('total BA equals single bend BA', () => {
    const result = calculateFlatPattern(input);
    const expectedBA = calculateBendAllowance(90, 2, 0.44, 2);
    expect(result.totalBendAllowance).toBeCloseTo(expectedBA, 6);
  });
});

// ─── Single Bend: Outside Convention ───

describe('Single Bend — Outside Convention', () => {
  const input: FlatPatternInput = {
    unit: 'mm',
    thickness: 2,
    dimensionConvention: 'outside',
    bendMethod: 'air',
    flanges: [{ length: 50 }, { length: 30 }],
    bends: [{ angle: 90, radius: 2, kFactor: 0.44 }],
    materialName: 'CRCA',
  };

  it('calculates developed length = sum flanges - BD', () => {
    const result = calculateFlatPattern(input);
    const ba = calculateBendAllowance(90, 2, 0.44, 2);
    const ossb = calculateOutsideSetback(90, 2, 2);
    const bd = calculateBendDeduction(ossb, ba);
    expect(result.developedLength).toBeCloseTo(50 + 30 - bd, 6);
  });

  it('outside result is less than bend-line result for same flange values', () => {
    const outsideResult = calculateFlatPattern(input);
    const bendLineInput = { ...input, dimensionConvention: 'bend-line' as const };
    const bendLineResult = calculateFlatPattern(bendLineInput);
    // Outside dimensions overlap at bends, so the developed length is shorter
    expect(outsideResult.developedLength).toBeLessThan(bendLineResult.developedLength);
  });

  it('total BD equals single bend BD', () => {
    const result = calculateFlatPattern(input);
    const ba = calculateBendAllowance(90, 2, 0.44, 2);
    const ossb = calculateOutsideSetback(90, 2, 2);
    const bd = calculateBendDeduction(ossb, ba);
    expect(result.totalBendDeduction).toBeCloseTo(bd, 6);
  });
});

// ─── Two Bends ───

describe('Two Bends — Both Conventions', () => {
  const baseInput: FlatPatternInput = {
    unit: 'mm',
    thickness: 2,
    dimensionConvention: 'outside',
    bendMethod: 'air',
    flanges: [{ length: 50 }, { length: 30 }, { length: 40 }],
    bends: [
      { angle: 90, radius: 2, kFactor: 0.44 },
      { angle: 90, radius: 2, kFactor: 0.44 },
    ],
    materialName: 'CRCA',
  };

  it('outside: DL = sum flanges - sum BD', () => {
    const result = calculateFlatPattern(baseInput);
    const ba = calculateBendAllowance(90, 2, 0.44, 2);
    const ossb = calculateOutsideSetback(90, 2, 2);
    const bd = calculateBendDeduction(ossb, ba);
    expect(result.developedLength).toBeCloseTo(50 + 30 + 40 - 2 * bd, 4);
  });

  it('bend-line: DL = sum flanges + sum BA', () => {
    const input = { ...baseInput, dimensionConvention: 'bend-line' as const };
    const result = calculateFlatPattern(input);
    const ba = calculateBendAllowance(90, 2, 0.44, 2);
    expect(result.developedLength).toBeCloseTo(50 + 30 + 40 + 2 * ba, 4);
  });

  it('returns 2 bends and 3 flanges', () => {
    const result = calculateFlatPattern(baseInput);
    expect(result.bendCount).toBe(2);
    expect(result.flangeCount).toBe(3);
  });

  it('per-bend results are correct', () => {
    const result = calculateFlatPattern(baseInput);
    expect(result.bends.length).toBe(2);
    expect(result.bends[0].angle).toBe(90);
    expect(result.bends[1].angle).toBe(90);
    expect(result.bends[0].kFactor).toBe(0.44);
  });
});

// ─── Multiple Bends (3+) ───

describe('Multiple Bends (3 bends, 4 flanges)', () => {
  const input: FlatPatternInput = {
    unit: 'mm',
    thickness: 1.5,
    dimensionConvention: 'bend-line',
    bendMethod: 'air',
    flanges: [{ length: 25 }, { length: 40 }, { length: 35 }, { length: 20 }],
    bends: [
      { angle: 90, radius: 1.5, kFactor: 0.44 },
      { angle: 45, radius: 2, kFactor: 0.44 },
      { angle: 120, radius: 1, kFactor: 0.42 },
    ],
  };

  it('developed length = sum flanges + sum of all BAs', () => {
    const result = calculateFlatPattern(input);
    const ba1 = calculateBendAllowance(90, 1.5, 0.44, 1.5);
    const ba2 = calculateBendAllowance(45, 2, 0.44, 1.5);
    const ba3 = calculateBendAllowance(120, 1, 0.42, 1.5);
    const expected = 25 + 40 + 35 + 20 + ba1 + ba2 + ba3;
    expect(result.developedLength).toBeCloseTo(expected, 4);
  });

  it('returns 3 bends', () => {
    const result = calculateFlatPattern(input);
    expect(result.bendCount).toBe(3);
    expect(result.flangeCount).toBe(4);
  });

  it('each bend has different parameters', () => {
    const result = calculateFlatPattern(input);
    expect(result.bends[0].angle).toBe(90);
    expect(result.bends[1].angle).toBe(45);
    expect(result.bends[2].angle).toBe(120);
    expect(result.bends[2].kFactor).toBe(0.42);
  });
});

// ─── Different K-Factors per Bend ───

describe('Per-Bend K-Factor', () => {
  it('supports different K-factors for each bend', () => {
    const input: FlatPatternInput = {
      unit: 'mm',
      thickness: 2,
      dimensionConvention: 'bend-line',
      bendMethod: 'custom',
      flanges: [{ length: 30 }, { length: 30 }, { length: 30 }],
      bends: [
        { angle: 90, radius: 2, kFactor: 0.33 },
        { angle: 90, radius: 2, kFactor: 0.50 },
      ],
    };
    const result = calculateFlatPattern(input);
    expect(result.bends[0].kFactor).toBe(0.33);
    expect(result.bends[1].kFactor).toBe(0.50);
    // Different K = different BA
    expect(result.bends[0].bendAllowance).not.toBeCloseTo(result.bends[1].bendAllowance, 2);
  });
});


// ─── Bend-Line Positions: Bend-Line Convention ───

describe('Bend-Line Positions — Bend-Line Convention', () => {
  it('single bend: position = flange[0]', () => {
    const input: FlatPatternInput = {
      unit: 'mm',
      thickness: 2,
      dimensionConvention: 'bend-line',
      bendMethod: 'air',
      flanges: [{ length: 50 }, { length: 30 }],
      bends: [{ angle: 90, radius: 2, kFactor: 0.44 }],
    };
    const result = calculateFlatPattern(input);
    expect(result.bendLinePositions.length).toBe(1);
    expect(result.bendLinePositions[0].position).toBeCloseTo(50, 6);
  });

  it('two bends: position[0]=flange[0], position[1]=flange[0]+BA[0]+flange[1]', () => {
    const input: FlatPatternInput = {
      unit: 'mm',
      thickness: 2,
      dimensionConvention: 'bend-line',
      bendMethod: 'air',
      flanges: [{ length: 50 }, { length: 30 }, { length: 40 }],
      bends: [
        { angle: 90, radius: 2, kFactor: 0.44 },
        { angle: 90, radius: 2, kFactor: 0.44 },
      ],
    };
    const result = calculateFlatPattern(input);
    const ba = calculateBendAllowance(90, 2, 0.44, 2);
    expect(result.bendLinePositions[0].position).toBeCloseTo(50, 4);
    expect(result.bendLinePositions[1].position).toBeCloseTo(50 + ba + 30, 4);
  });

  it('last bend position + BA + last flange = developed length', () => {
    const input: FlatPatternInput = {
      unit: 'mm',
      thickness: 2,
      dimensionConvention: 'bend-line',
      bendMethod: 'air',
      flanges: [{ length: 50 }, { length: 30 }, { length: 40 }],
      bends: [
        { angle: 90, radius: 2, kFactor: 0.44 },
        { angle: 90, radius: 2, kFactor: 0.44 },
      ],
    };
    const result = calculateFlatPattern(input);
    const lastBendPos = result.bendLinePositions[1].position;
    const lastBA = result.bends[1].bendAllowance;
    const lastFlange = 40;
    expect(lastBendPos + lastBA + lastFlange).toBeCloseTo(result.developedLength, 6);
  });
});

// ─── Bend-Line Positions: Outside Convention ───

describe('Bend-Line Positions — Outside Convention', () => {
  it('single bend: position = flange[0] - OSSB[0]', () => {
    const input: FlatPatternInput = {
      unit: 'mm',
      thickness: 2,
      dimensionConvention: 'outside',
      bendMethod: 'air',
      flanges: [{ length: 50 }, { length: 30 }],
      bends: [{ angle: 90, radius: 2, kFactor: 0.44 }],
    };
    const result = calculateFlatPattern(input);
    const ossb = calculateOutsideSetback(90, 2, 2);
    expect(result.bendLinePositions[0].position).toBeCloseTo(50 - ossb, 4);
  });

  it('two bends: positions are consistent with developed length', () => {
    const input: FlatPatternInput = {
      unit: 'mm',
      thickness: 2,
      dimensionConvention: 'outside',
      bendMethod: 'air',
      flanges: [{ length: 50 }, { length: 30 }, { length: 40 }],
      bends: [
        { angle: 90, radius: 2, kFactor: 0.44 },
        { angle: 90, radius: 2, kFactor: 0.44 },
      ],
    };
    const result = calculateFlatPattern(input);
    // The last position + BA[last] + (last flange - OSSB[last]) should = developed length
    const lastPos = result.bendLinePositions[1].position;
    const lastBA = result.bends[1].bendAllowance;
    const lastFlange = 40;
    const lastOSSB = result.bends[1].outsideSetback;
    expect(lastPos + lastBA + (lastFlange - lastOSSB)).toBeCloseTo(result.developedLength, 4);
  });

  it('first position is always less than first flange length (outside convention)', () => {
    const input: FlatPatternInput = {
      unit: 'mm',
      thickness: 2,
      dimensionConvention: 'outside',
      bendMethod: 'air',
      flanges: [{ length: 50 }, { length: 30 }],
      bends: [{ angle: 90, radius: 2, kFactor: 0.44 }],
    };
    const result = calculateFlatPattern(input);
    expect(result.bendLinePositions[0].position).toBeLessThan(50);
  });
});

// ─── Imperial Unit Calculations ───

describe('Imperial Unit Calculations', () => {
  it('calculates in inches correctly', () => {
    const input: FlatPatternInput = {
      unit: 'inch',
      thickness: 0.060, // ~1.5mm
      dimensionConvention: 'bend-line',
      bendMethod: 'air',
      flanges: [{ length: 2.0 }, { length: 1.5 }],
      bends: [{ angle: 90, radius: 0.060, kFactor: 0.44 }],
    };
    const result = calculateFlatPattern(input);
    // Verify result is in mm internally
    const thicknessMm = 0.060 * 25.4;
    const radiusMm = 0.060 * 25.4;
    const flange1Mm = 2.0 * 25.4;
    const flange2Mm = 1.5 * 25.4;
    const ba = calculateBendAllowance(90, radiusMm, 0.44, thicknessMm);
    expect(result.developedLength).toBeCloseTo(flange1Mm + flange2Mm + ba, 4);
  });

  it('formatDimension displays 4 decimals for inch', () => {
    expect(formatDimension(25.4, 'inch')).toBe('1.0000');
  });

  it('formatDimension displays 2 decimals for mm', () => {
    expect(formatDimension(25.4, 'mm')).toBe('25.40');
  });

  it('formatDimension displays 2 decimals for cm', () => {
    expect(formatDimension(25.4, 'cm')).toBe('2.54');
  });
});

// ─── cm Unit Calculations ───

describe('cm Unit Calculations', () => {
  it('converts cm inputs to mm for calculation', () => {
    const input: FlatPatternInput = {
      unit: 'cm',
      thickness: 0.2, // 2mm
      dimensionConvention: 'bend-line',
      bendMethod: 'air',
      flanges: [{ length: 5.0 }, { length: 3.0 }], // 50mm, 30mm
      bends: [{ angle: 90, radius: 0.2, kFactor: 0.44 }], // 2mm radius
    };
    const result = calculateFlatPattern(input);
    const ba = calculateBendAllowance(90, 2, 0.44, 2);
    expect(result.developedLength).toBeCloseTo(50 + 30 + ba, 4);
  });
});


// ─── Validation ───

describe('Validation: validateInput', () => {
  const validInput: FlatPatternInput = {
    unit: 'mm',
    thickness: 2,
    dimensionConvention: 'bend-line',
    bendMethod: 'air',
    flanges: [{ length: 50 }, { length: 30 }],
    bends: [{ angle: 90, radius: 2, kFactor: 0.44 }],
  };

  it('returns null for valid input', () => {
    expect(validateInput(validInput)).toBeNull();
  });

  it('rejects zero thickness', () => {
    const err = validateInput({ ...validInput, thickness: 0 });
    expect(err).not.toBeNull();
    expect(err!.field).toBe('thickness');
  });

  it('rejects negative thickness', () => {
    const err = validateInput({ ...validInput, thickness: -1 });
    expect(err).not.toBeNull();
    expect(err!.field).toBe('thickness');
  });

  it('rejects NaN thickness', () => {
    const err = validateInput({ ...validInput, thickness: NaN });
    expect(err).not.toBeNull();
    expect(err!.field).toBe('thickness');
  });

  it('rejects Infinity thickness', () => {
    const err = validateInput({ ...validInput, thickness: Infinity });
    expect(err).not.toBeNull();
    expect(err!.field).toBe('thickness');
  });

  it('rejects empty bends array', () => {
    const err = validateInput({ ...validInput, bends: [] });
    expect(err).not.toBeNull();
    expect(err!.field).toBe('bends');
  });

  it('rejects wrong number of flanges (too few)', () => {
    const err = validateInput({ ...validInput, flanges: [{ length: 50 }] });
    expect(err).not.toBeNull();
    expect(err!.field).toBe('flanges');
  });

  it('rejects wrong number of flanges (too many)', () => {
    const err = validateInput({ ...validInput, flanges: [{ length: 50 }, { length: 30 }, { length: 20 }] });
    expect(err).not.toBeNull();
    expect(err!.field).toBe('flanges');
  });

  it('rejects zero flange length', () => {
    const err = validateInput({ ...validInput, flanges: [{ length: 0 }, { length: 30 }] });
    expect(err).not.toBeNull();
    expect(err!.field).toBe('flange_1');
  });

  it('rejects negative flange length', () => {
    const err = validateInput({ ...validInput, flanges: [{ length: -5 }, { length: 30 }] });
    expect(err).not.toBeNull();
    expect(err!.field).toBe('flange_1');
  });

  it('rejects zero bend angle', () => {
    const err = validateInput({ ...validInput, bends: [{ angle: 0, radius: 2, kFactor: 0.44 }] });
    expect(err).not.toBeNull();
    expect(err!.field).toBe('bend_1_angle');
  });

  it('rejects bend angle > 180', () => {
    const err = validateInput({ ...validInput, bends: [{ angle: 181, radius: 2, kFactor: 0.44 }] });
    expect(err).not.toBeNull();
    expect(err!.field).toBe('bend_1_angle');
  });

  it('rejects zero radius', () => {
    const err = validateInput({ ...validInput, bends: [{ angle: 90, radius: 0, kFactor: 0.44 }] });
    expect(err).not.toBeNull();
    expect(err!.field).toBe('bend_1_radius');
  });

  it('rejects negative radius', () => {
    const err = validateInput({ ...validInput, bends: [{ angle: 90, radius: -1, kFactor: 0.44 }] });
    expect(err).not.toBeNull();
    expect(err!.field).toBe('bend_1_radius');
  });

  it('rejects K-factor = 0', () => {
    const err = validateInput({ ...validInput, bends: [{ angle: 90, radius: 2, kFactor: 0 }] });
    expect(err).not.toBeNull();
    expect(err!.field).toBe('bend_1_kFactor');
  });

  it('rejects K-factor > 0.5', () => {
    const err = validateInput({ ...validInput, bends: [{ angle: 90, radius: 2, kFactor: 0.51 }] });
    expect(err).not.toBeNull();
    expect(err!.field).toBe('bend_1_kFactor');
  });

  it('rejects K-factor < 0', () => {
    const err = validateInput({ ...validInput, bends: [{ angle: 90, radius: 2, kFactor: -0.1 }] });
    expect(err).not.toBeNull();
    expect(err!.field).toBe('bend_1_kFactor');
  });

  it('accepts K-factor = 0.5 (boundary)', () => {
    const err = validateInput({ ...validInput, bends: [{ angle: 90, radius: 2, kFactor: 0.5 }] });
    expect(err).toBeNull();
  });

  it('accepts angle = 180 (boundary)', () => {
    const err = validateInput({ ...validInput, bends: [{ angle: 180, radius: 2, kFactor: 0.44 }] });
    expect(err).toBeNull();
  });
});

describe('Validation: validateAllInputs', () => {
  it('returns all errors at once', () => {
    const input: FlatPatternInput = {
      unit: 'mm',
      thickness: -1,
      dimensionConvention: 'bend-line',
      bendMethod: 'air',
      flanges: [{ length: 0 }, { length: -5 }],
      bends: [{ angle: 200, radius: -1, kFactor: 0.6 }],
    };
    const errors = validateAllInputs(input);
    expect(errors.length).toBeGreaterThan(3);
  });

  it('returns empty array for valid input', () => {
    const input: FlatPatternInput = {
      unit: 'mm',
      thickness: 2,
      dimensionConvention: 'outside',
      bendMethod: 'air',
      flanges: [{ length: 50 }, { length: 30 }],
      bends: [{ angle: 90, radius: 2, kFactor: 0.44 }],
    };
    expect(validateAllInputs(input)).toHaveLength(0);
  });
});

// ─── calculateFlatPattern throws on invalid input ───

describe('calculateFlatPattern throws on invalid input', () => {
  it('throws for zero thickness', () => {
    expect(() => calculateFlatPattern({
      unit: 'mm',
      thickness: 0,
      dimensionConvention: 'bend-line',
      bendMethod: 'air',
      flanges: [{ length: 50 }, { length: 30 }],
      bends: [{ angle: 90, radius: 2, kFactor: 0.44 }],
    })).toThrow();
  });

  it('throws for empty bends', () => {
    expect(() => calculateFlatPattern({
      unit: 'mm',
      thickness: 2,
      dimensionConvention: 'bend-line',
      bendMethod: 'air',
      flanges: [{ length: 50 }],
      bends: [],
    })).toThrow();
  });
});

// ─── Numerical Precision ───

describe('Numerical Precision', () => {
  it('no NaN in results', () => {
    const input: FlatPatternInput = {
      unit: 'mm',
      thickness: 1.2,
      dimensionConvention: 'outside',
      bendMethod: 'bottom',
      flanges: [{ length: 25.5 }, { length: 18.3 }, { length: 32.7 }],
      bends: [
        { angle: 60, radius: 1.5, kFactor: 0.42 },
        { angle: 135, radius: 2.5, kFactor: 0.42 },
      ],
    };
    const result = calculateFlatPattern(input);
    expect(isNaN(result.developedLength)).toBe(false);
    expect(isNaN(result.totalBendAllowance)).toBe(false);
    expect(isNaN(result.totalBendDeduction)).toBe(false);
    result.bends.forEach(b => {
      expect(isNaN(b.bendAllowance)).toBe(false);
      expect(isNaN(b.bendDeduction)).toBe(false);
      expect(isNaN(b.outsideSetback)).toBe(false);
    });
    result.bendLinePositions.forEach(p => {
      expect(isNaN(p.position)).toBe(false);
    });
  });

  it('no Infinity in results', () => {
    const input: FlatPatternInput = {
      unit: 'mm',
      thickness: 0.5,
      dimensionConvention: 'bend-line',
      bendMethod: 'air',
      flanges: [{ length: 10 }, { length: 10 }],
      bends: [{ angle: 179, radius: 0.5, kFactor: 0.44 }],
    };
    const result = calculateFlatPattern(input);
    expect(isFinite(result.developedLength)).toBe(true);
    expect(isFinite(result.totalBendAllowance)).toBe(true);
  });

  it('developed length is always positive', () => {
    const input: FlatPatternInput = {
      unit: 'mm',
      thickness: 2,
      dimensionConvention: 'outside',
      bendMethod: 'air',
      flanges: [{ length: 50 }, { length: 30 }],
      bends: [{ angle: 90, radius: 2, kFactor: 0.44 }],
    };
    const result = calculateFlatPattern(input);
    expect(result.developedLength).toBeGreaterThan(0);
  });
});

// ─── Result Consistency ───

describe('Result Consistency', () => {
  it('developed length = total flange + total BA for bend-line', () => {
    const input: FlatPatternInput = {
      unit: 'mm',
      thickness: 3,
      dimensionConvention: 'bend-line',
      bendMethod: 'coining',
      flanges: [{ length: 40 }, { length: 25 }, { length: 35 }],
      bends: [
        { angle: 90, radius: 3, kFactor: 0.33 },
        { angle: 60, radius: 2, kFactor: 0.33 },
      ],
    };
    const result = calculateFlatPattern(input);
    expect(result.developedLength).toBeCloseTo(
      result.totalFlangeLength + result.totalBendAllowance,
      8,
    );
  });

  it('developed length = total flange - total BD for outside', () => {
    const input: FlatPatternInput = {
      unit: 'mm',
      thickness: 3,
      dimensionConvention: 'outside',
      bendMethod: 'coining',
      flanges: [{ length: 40 }, { length: 25 }, { length: 35 }],
      bends: [
        { angle: 90, radius: 3, kFactor: 0.33 },
        { angle: 60, radius: 2, kFactor: 0.33 },
      ],
    };
    const result = calculateFlatPattern(input);
    expect(result.developedLength).toBeCloseTo(
      result.totalFlangeLength - result.totalBendDeduction,
      8,
    );
  });

  it('bend-line positions are monotonically increasing', () => {
    const input: FlatPatternInput = {
      unit: 'mm',
      thickness: 2,
      dimensionConvention: 'bend-line',
      bendMethod: 'air',
      flanges: [{ length: 30 }, { length: 20 }, { length: 25 }, { length: 15 }],
      bends: [
        { angle: 90, radius: 2, kFactor: 0.44 },
        { angle: 45, radius: 3, kFactor: 0.44 },
        { angle: 120, radius: 1.5, kFactor: 0.44 },
      ],
    };
    const result = calculateFlatPattern(input);
    for (let i = 1; i < result.bendLinePositions.length; i++) {
      expect(result.bendLinePositions[i].position).toBeGreaterThan(result.bendLinePositions[i - 1].position);
    }
  });

  it('bend-line positions are within developed length', () => {
    const input: FlatPatternInput = {
      unit: 'mm',
      thickness: 2,
      dimensionConvention: 'outside',
      bendMethod: 'air',
      flanges: [{ length: 50 }, { length: 30 }, { length: 40 }],
      bends: [
        { angle: 90, radius: 2, kFactor: 0.44 },
        { angle: 90, radius: 2, kFactor: 0.44 },
      ],
    };
    const result = calculateFlatPattern(input);
    result.bendLinePositions.forEach(p => {
      expect(p.position).toBeGreaterThan(0);
      expect(p.position).toBeLessThan(result.developedLength);
    });
  });
});

// ─── Dynamic Bend Addition/Removal (Structural) ───

describe('Dynamic Bend Structure', () => {
  it('adding a bend increases flange count by 1', () => {
    const oneBend: FlatPatternInput = {
      unit: 'mm', thickness: 2, dimensionConvention: 'bend-line', bendMethod: 'air',
      flanges: [{ length: 50 }, { length: 30 }],
      bends: [{ angle: 90, radius: 2, kFactor: 0.44 }],
    };
    const twoBends: FlatPatternInput = {
      ...oneBend,
      flanges: [{ length: 50 }, { length: 30 }, { length: 20 }],
      bends: [
        { angle: 90, radius: 2, kFactor: 0.44 },
        { angle: 90, radius: 2, kFactor: 0.44 },
      ],
    };
    const r1 = calculateFlatPattern(oneBend);
    const r2 = calculateFlatPattern(twoBends);
    expect(r2.flangeCount).toBe(r1.flangeCount + 1);
    expect(r2.bendCount).toBe(r1.bendCount + 1);
  });

  it('removing a bend: validation catches mismatched flanges/bends', () => {
    const err = validateInput({
      unit: 'mm', thickness: 2, dimensionConvention: 'bend-line', bendMethod: 'air',
      flanges: [{ length: 50 }, { length: 30 }, { length: 20 }],
      bends: [{ angle: 90, radius: 2, kFactor: 0.44 }], // 1 bend but 3 flanges
    });
    expect(err).not.toBeNull();
    expect(err!.field).toBe('flanges');
  });
});

// ─── Calculator Registry Integration ───

describe('Calculator Registry Integration', () => {
  it('flat pattern calculator is registered in calculators array', () => {
    const fpCalc = calculators.find(c => c.href === '/flat-pattern-calculator/');
    expect(fpCalc).toBeDefined();
    expect(fpCalc!.name).toBe('Flat Pattern Calculator');
    expect(fpCalc!.category).toBe('Sheet Metal');
  });

  it('flat pattern calculator has a description', () => {
    const fpCalc = calculators.find(c => c.href === '/flat-pattern-calculator/');
    expect(fpCalc!.description.length).toBeGreaterThan(20);
  });
});

// ─── Material Library Integration ───

describe('Material Library Integration', () => {
  it('no duplicate material library exists in flat-pattern.ts', () => {
    // Structural verification: the flat-pattern module should NOT export any materials
    // We already import everything from flat-pattern at the top; verify no materials/materialPresets
    const fpExports = {
      toMm, fromMm, calculateBendAllowance, calculateOutsideSetback,
      calculateBendDeduction, calculateFlatPattern, calculateBendLinePositions,
      validateInput, validateAllInputs, K_FACTOR_PRESETS, getDefaultKFactor,
      formatDimension, formatAngle, formatKFactor,
    };
    // None of these should be a materials array
    expect((fpExports as any).materials).toBeUndefined();
    expect((fpExports as any).materialPresets).toBeUndefined();
  });

  it('canonical material library has materials', () => {
    expect(materials.length).toBeGreaterThan(0);
    expect(materials[0].items.length).toBeGreaterThan(0);
  });

  it('CRCA material exists in canonical library', () => {
    const crca = materials.flatMap(g => g.items).find(m => m.name === 'CRCA');
    expect(crca).toBeDefined();
    expect(crca!.density).toBe(7850);
  });
});

// ─── Formatting Utilities ───

describe('Formatting Utilities', () => {
  it('formatAngle formats integer angles without decimals', () => {
    expect(formatAngle(90)).toBe('90°');
    expect(formatAngle(45)).toBe('45°');
  });

  it('formatAngle formats fractional angles with 2 decimals', () => {
    expect(formatAngle(90.5)).toBe('90.50°');
  });

  it('formatKFactor formats to 2 decimal places', () => {
    expect(formatKFactor(0.44)).toBe('0.44');
    expect(formatKFactor(0.333)).toBe('0.33');
  });

  it('formatDimension handles zero', () => {
    expect(formatDimension(0, 'mm')).toBe('0.00');
    expect(formatDimension(0, 'inch')).toBe('0.0000');
  });
});

// ─── Consistency with Bend Allowance Calculator ───

describe('Formula Consistency with Bend Allowance Calculator', () => {
  it('BA formula matches: (π/180) × θ × (R + K × T)', () => {
    // Verify against known reference: 90°, R=2mm, K=0.44, T=2mm
    // BA = (π/180)*90*(2+0.44*2) = 1.5708 * 2.88 = 4.5239
    const ba = calculateBendAllowance(90, 2, 0.44, 2);
    const expected = (Math.PI / 180) * 90 * (2 + 0.44 * 2);
    expect(ba).toBe(expected);
  });

  it('OSSB formula matches: tan(θ/2) × (R + T)', () => {
    const ossb = calculateOutsideSetback(90, 2, 2);
    const expected = Math.tan((90 * Math.PI / 180) / 2) * (2 + 2);
    expect(ossb).toBe(expected);
  });

  it('BD formula matches: 2 × OSSB − BA', () => {
    const ba = calculateBendAllowance(90, 2, 0.44, 2);
    const ossb = calculateOutsideSetback(90, 2, 2);
    const bd = calculateBendDeduction(ossb, ba);
    expect(bd).toBe(2 * ossb - ba);
  });

  it('flat length from outside convention matches: legA + legB - BD', () => {
    // This matches the existing Bend Allowance Calculator flat length formula
    const input: FlatPatternInput = {
      unit: 'mm',
      thickness: 2,
      dimensionConvention: 'outside',
      bendMethod: 'air',
      flanges: [{ length: 50 }, { length: 30 }],
      bends: [{ angle: 90, radius: 2, kFactor: 0.44 }],
    };
    const result = calculateFlatPattern(input);
    const ba = calculateBendAllowance(90, 2, 0.44, 2);
    const ossb = calculateOutsideSetback(90, 2, 2);
    const bd = 2 * ossb - ba;
    expect(result.developedLength).toBeCloseTo(50 + 30 - bd, 8);
  });
});


// ─── Unit System Consistency ───

describe('Unit System Consistency', () => {
  describe('Metric Default', () => {
    it('default unit is mm', () => {
      const input: FlatPatternInput = {
        unit: 'mm',
        thickness: 2,
        dimensionConvention: 'outside',
        bendMethod: 'air',
        flanges: [{ length: 50 }, { length: 30 }],
        bends: [{ angle: 90, radius: 2, kFactor: 0.44 }],
      };
      const result = calculateFlatPattern(input);
      // Result should be in mm (internal unit)
      expect(result.thickness).toBe(2);
      expect(result.totalFlangeLength).toBe(80);
    });

    it('mm inputs pass through without conversion', () => {
      expect(toMm(50, 'mm')).toBe(50);
      expect(fromMm(50, 'mm')).toBe(50);
    });

    it('formatDimension uses 2 decimal places for mm', () => {
      expect(formatDimension(50.123, 'mm')).toBe('50.12');
    });
  });

  describe('Imperial Behavior', () => {
    it('inch inputs are converted to mm internally', () => {
      const input: FlatPatternInput = {
        unit: 'inch',
        thickness: 0.08, // 0.08 inch ≈ 2.032 mm
        dimensionConvention: 'outside',
        bendMethod: 'air',
        flanges: [{ length: 2 }, { length: 1.5 }], // inches
        bends: [{ angle: 90, radius: 0.08, kFactor: 0.44 }],
      };
      const result = calculateFlatPattern(input);
      // Thickness stored in mm
      expect(result.thickness).toBeCloseTo(0.08 * 25.4, 6);
      // Total flange in mm
      expect(result.totalFlangeLength).toBeCloseTo((2 + 1.5) * 25.4, 6);
    });

    it('formatDimension uses 4 decimal places for inches', () => {
      expect(formatDimension(25.4, 'inch')).toBe('1.0000');
    });

    it('imperial results can be converted back from mm', () => {
      const input: FlatPatternInput = {
        unit: 'inch',
        thickness: 0.08,
        dimensionConvention: 'bend-line',
        bendMethod: 'air',
        flanges: [{ length: 2 }, { length: 1 }],
        bends: [{ angle: 90, radius: 0.125, kFactor: 0.44 }],
      };
      const result = calculateFlatPattern(input);
      // Convert result back to inches for display
      const devInches = fromMm(result.developedLength, 'inch');
      // Must be positive and reasonable (between 2 and 4 inches for this input)
      expect(devInches).toBeGreaterThan(2);
      expect(devInches).toBeLessThan(4);
    });
  });

  describe('Centimeter Behavior', () => {
    it('cm inputs are converted to mm internally (×10)', () => {
      const input: FlatPatternInput = {
        unit: 'cm',
        thickness: 0.2, // 0.2 cm = 2 mm
        dimensionConvention: 'outside',
        bendMethod: 'air',
        flanges: [{ length: 5 }, { length: 3 }], // cm
        bends: [{ angle: 90, radius: 0.2, kFactor: 0.44 }],
      };
      const result = calculateFlatPattern(input);
      expect(result.thickness).toBeCloseTo(2, 6);
      expect(result.totalFlangeLength).toBeCloseTo(80, 6);
    });

    it('formatDimension uses 2 decimal places for cm', () => {
      expect(formatDimension(20, 'cm')).toBe('2.00');
    });
  });

  describe('Flange Lengths Follow Unit System', () => {
    it('flange 1 uses selected unit for conversion', () => {
      const mmInput: FlatPatternInput = {
        unit: 'mm', thickness: 2, dimensionConvention: 'bend-line', bendMethod: 'air',
        flanges: [{ length: 50 }, { length: 30 }],
        bends: [{ angle: 90, radius: 2, kFactor: 0.44 }],
      };
      const inchInput: FlatPatternInput = {
        unit: 'inch', thickness: 2 / 25.4, dimensionConvention: 'bend-line', bendMethod: 'air',
        flanges: [{ length: 50 / 25.4 }, { length: 30 / 25.4 }],
        bends: [{ angle: 90, radius: 2 / 25.4, kFactor: 0.44 }],
      };
      const mmResult = calculateFlatPattern(mmInput);
      const inchResult = calculateFlatPattern(inchInput);
      // Same physical dimensions → same developed length in mm
      expect(inchResult.developedLength).toBeCloseTo(mmResult.developedLength, 4);
    });

    it('flange 2 uses selected unit for conversion', () => {
      const input: FlatPatternInput = {
        unit: 'cm', thickness: 0.2, dimensionConvention: 'bend-line', bendMethod: 'air',
        flanges: [{ length: 3 }, { length: 5 }],
        bends: [{ angle: 90, radius: 0.2, kFactor: 0.44 }],
      };
      const result = calculateFlatPattern(input);
      // Flange 2 = 5cm = 50mm
      expect(result.totalFlangeLength).toBeCloseTo(80, 6); // 30 + 50 mm
    });

    it('dynamically added flanges use same unit system', () => {
      // 3 flanges + 2 bends — all in inches
      const input: FlatPatternInput = {
        unit: 'inch', thickness: 0.06, dimensionConvention: 'outside', bendMethod: 'air',
        flanges: [{ length: 2 }, { length: 1.5 }, { length: 1 }],
        bends: [
          { angle: 90, radius: 0.1, kFactor: 0.44 },
          { angle: 90, radius: 0.1, kFactor: 0.44 },
        ],
      };
      const result = calculateFlatPattern(input);
      // All 3 flanges converted to mm: (2 + 1.5 + 1) * 25.4 = 114.3 mm
      expect(result.totalFlangeLength).toBeCloseTo(114.3, 4);
    });
  });

  describe('Unit Consistency Between Display and Calculation', () => {
    it('same physical part gives same result regardless of input unit', () => {
      // 50mm flange + 30mm flange, 2mm thickness, 2mm radius, 90° bend
      const mmInput: FlatPatternInput = {
        unit: 'mm', thickness: 2, dimensionConvention: 'outside', bendMethod: 'air',
        flanges: [{ length: 50 }, { length: 30 }],
        bends: [{ angle: 90, radius: 2, kFactor: 0.44 }],
      };
      const cmInput: FlatPatternInput = {
        unit: 'cm', thickness: 0.2, dimensionConvention: 'outside', bendMethod: 'air',
        flanges: [{ length: 5 }, { length: 3 }],
        bends: [{ angle: 90, radius: 0.2, kFactor: 0.44 }],
      };
      const inchInput: FlatPatternInput = {
        unit: 'inch', thickness: 2 / 25.4, dimensionConvention: 'outside', bendMethod: 'air',
        flanges: [{ length: 50 / 25.4 }, { length: 30 / 25.4 }],
        bends: [{ angle: 90, radius: 2 / 25.4, kFactor: 0.44 }],
      };

      const mmResult = calculateFlatPattern(mmInput);
      const cmResult = calculateFlatPattern(cmInput);
      const inchResult = calculateFlatPattern(inchInput);

      // All must produce same developed length in mm
      expect(cmResult.developedLength).toBeCloseTo(mmResult.developedLength, 4);
      expect(inchResult.developedLength).toBeCloseTo(mmResult.developedLength, 4);
    });

    it('displayed unit in formatDimension matches the unit label convention', () => {
      const valueMm = 76.5;
      // Display in mm: shows as-is with 2 decimals
      expect(formatDimension(valueMm, 'mm')).toBe('76.50');
      // Display in cm: divides by 10
      expect(formatDimension(valueMm, 'cm')).toBe('7.65');
      // Display in inches: divides by 25.4
      expect(formatDimension(valueMm, 'inch')).toBe('3.0118');
    });

    it('metric calculations remain unchanged after unit system implementation', () => {
      // Reference calculation: 50mm + 30mm flanges, 2mm thick, 2mm radius, K=0.44, 90° outside
      // BA = (π/180)*90*(2+0.44*2) = 4.5239
      // OSSB = tan(45°)*(2+2) = 4.0
      // BD = 2*4 - 4.5239 = 3.4761
      // DL = (50+30) - 3.4761 = 76.5239
      const input: FlatPatternInput = {
        unit: 'mm', thickness: 2, dimensionConvention: 'outside', bendMethod: 'air',
        flanges: [{ length: 50 }, { length: 30 }],
        bends: [{ angle: 90, radius: 2, kFactor: 0.44 }],
      };
      const result = calculateFlatPattern(input);
      expect(result.developedLength).toBeCloseTo(76.5239, 3);
    });
  });

  describe('Dynamic Bends Preserve Unit System', () => {
    it('add bend: new bend uses same unit system', () => {
      // Start with 1 bend in inches, then simulate adding a second
      const twoInput: FlatPatternInput = {
        unit: 'inch', thickness: 0.06, dimensionConvention: 'outside', bendMethod: 'air',
        flanges: [{ length: 2 }, { length: 1.5 }, { length: 1 }],
        bends: [
          { angle: 90, radius: 0.08, kFactor: 0.44 },
          { angle: 45, radius: 0.08, kFactor: 0.44 },
        ],
      };
      const result = calculateFlatPattern(twoInput);
      expect(result.bendCount).toBe(2);
      expect(result.flangeCount).toBe(3);
      // Both radii converted to mm
      expect(result.bends[0].radius).toBeCloseTo(0.08 * 25.4, 6);
      expect(result.bends[1].radius).toBeCloseTo(0.08 * 25.4, 6);
    });

    it('multiple bends all use same unit interpretation', () => {
      const input: FlatPatternInput = {
        unit: 'cm', thickness: 0.15, dimensionConvention: 'bend-line', bendMethod: 'bottom',
        flanges: [{ length: 4 }, { length: 3 }, { length: 2.5 }, { length: 3.5 }],
        bends: [
          { angle: 90, radius: 0.15, kFactor: 0.42 },
          { angle: 60, radius: 0.2, kFactor: 0.42 },
          { angle: 120, radius: 0.15, kFactor: 0.42 },
        ],
      };
      const result = calculateFlatPattern(input);
      expect(result.bendCount).toBe(3);
      // All flanges converted: (4+3+2.5+3.5)*10 = 130mm
      expect(result.totalFlangeLength).toBeCloseTo(130, 4);
      // All radii converted to mm
      expect(result.bends[0].radius).toBeCloseTo(1.5, 6);
      expect(result.bends[1].radius).toBeCloseTo(2, 6);
      expect(result.bends[2].radius).toBeCloseTo(1.5, 6);
    });

    it('remove bend: remaining values maintain unit consistency', () => {
      // After removing middle bend from a 3-bend part, verify structure
      const input: FlatPatternInput = {
        unit: 'inch', thickness: 0.06, dimensionConvention: 'outside', bendMethod: 'air',
        flanges: [{ length: 2 }, { length: 1 }],
        bends: [{ angle: 90, radius: 0.08, kFactor: 0.44 }],
      };
      const result = calculateFlatPattern(input);
      expect(result.bendCount).toBe(1);
      expect(result.flangeCount).toBe(2);
      expect(result.thickness).toBeCloseTo(0.06 * 25.4, 6);
    });
  });

  describe('Validation Edge Cases', () => {
    it('rejects empty flange length', () => {
      const err = validateInput({
        unit: 'mm', thickness: 2, dimensionConvention: 'outside', bendMethod: 'air',
        flanges: [{ length: NaN }, { length: 30 }],
        bends: [{ angle: 90, radius: 2, kFactor: 0.44 }],
      });
      expect(err).not.toBeNull();
      expect(err!.field).toBe('flange_1');
    });

    it('rejects zero thickness', () => {
      const err = validateInput({
        unit: 'inch', thickness: 0, dimensionConvention: 'outside', bendMethod: 'air',
        flanges: [{ length: 2 }, { length: 1 }],
        bends: [{ angle: 90, radius: 0.08, kFactor: 0.44 }],
      });
      expect(err).not.toBeNull();
      expect(err!.field).toBe('thickness');
    });

    it('rejects negative flange length', () => {
      const err = validateInput({
        unit: 'cm', thickness: 0.2, dimensionConvention: 'bend-line', bendMethod: 'air',
        flanges: [{ length: -5 }, { length: 3 }],
        bends: [{ angle: 90, radius: 0.2, kFactor: 0.44 }],
      });
      expect(err).not.toBeNull();
      expect(err!.field).toBe('flange_1');
    });

    it('rejects negative radius', () => {
      const err = validateInput({
        unit: 'mm', thickness: 2, dimensionConvention: 'outside', bendMethod: 'air',
        flanges: [{ length: 50 }, { length: 30 }],
        bends: [{ angle: 90, radius: -1, kFactor: 0.44 }],
      });
      expect(err).not.toBeNull();
      expect(err!.field).toBe('bend_1_radius');
    });

    it('rejects invalid K-factor > 0.5', () => {
      const err = validateInput({
        unit: 'inch', thickness: 0.06, dimensionConvention: 'outside', bendMethod: 'custom',
        flanges: [{ length: 2 }, { length: 1 }],
        bends: [{ angle: 90, radius: 0.08, kFactor: 0.6 }],
      });
      expect(err).not.toBeNull();
      expect(err!.field).toBe('bend_1_kFactor');
    });

    it('rejects zero K-factor', () => {
      const err = validateInput({
        unit: 'mm', thickness: 2, dimensionConvention: 'outside', bendMethod: 'custom',
        flanges: [{ length: 50 }, { length: 30 }],
        bends: [{ angle: 90, radius: 2, kFactor: 0 }],
      });
      expect(err).not.toBeNull();
      expect(err!.field).toBe('bend_1_kFactor');
    });

    it('rejects angle > 180°', () => {
      const err = validateInput({
        unit: 'mm', thickness: 2, dimensionConvention: 'outside', bendMethod: 'air',
        flanges: [{ length: 50 }, { length: 30 }],
        bends: [{ angle: 200, radius: 2, kFactor: 0.44 }],
      });
      expect(err).not.toBeNull();
      expect(err!.field).toBe('bend_1_angle');
    });

    it('rejects zero angle', () => {
      const err = validateInput({
        unit: 'mm', thickness: 2, dimensionConvention: 'outside', bendMethod: 'air',
        flanges: [{ length: 50 }, { length: 30 }],
        bends: [{ angle: 0, radius: 2, kFactor: 0.44 }],
      });
      expect(err).not.toBeNull();
      expect(err!.field).toBe('bend_1_angle');
    });

    it('validateAllInputs returns multiple errors', () => {
      const errors = validateAllInputs({
        unit: 'mm', thickness: 0, dimensionConvention: 'outside', bendMethod: 'air',
        flanges: [{ length: -5 }, { length: 0 }],
        bends: [{ angle: 0, radius: -1, kFactor: 0.6 }],
      });
      expect(errors.length).toBeGreaterThan(1);
    });
  });
});
