/**
 * Flat Pattern / Developed Length Calculator — Core Calculation Engine
 *
 * Pure calculation functions with no DOM dependencies.
 * Calculates the developed flat length of a sheet-metal part containing
 * one or more bends.
 *
 * Supports two dimension conventions:
 * 1. BEND-LINE DIMENSIONS: Flange lengths measured between bend tangent lines.
 *    Developed Length = Σ(flange lengths) + Σ(bend allowances)
 *
 * 2. OUTSIDE / APEX DIMENSIONS: Flange lengths measured to the outside mold line.
 *    Developed Length = Σ(flange lengths) - Σ(bend deductions)
 *
 * Formulas (consistent with the existing Bend Allowance Calculator):
 *   BA = (π / 180) × θ × (R + K × T)
 *   OSSB = tan(θ / 2) × (R + T)
 *   BD = 2 × OSSB − BA
 *
 * Where:
 *   θ  = bend angle in degrees (included angle between the two legs)
 *   R  = inside bend radius
 *   K  = K-factor (neutral axis position ratio, 0 < K ≤ 0.5)
 *   T  = material thickness
 *
 * K-Factor presets by forming method (same as Bend Allowance Calculator):
 *   Air Bending:     0.44
 *   Bottom Bending:  0.42
 *   Coining:         0.33
 *   Custom:          user-specified
 *
 * All calculations use mm internally; convert only at input/output boundaries.
 */

// ─── Unit System ───

export type LengthUnit = 'mm' | 'cm' | 'inch';

/** Convert a value from the given unit to mm (canonical internal unit) */
export function toMm(value: number, unit: LengthUnit): number {
  switch (unit) {
    case 'mm': return value;
    case 'cm': return value * 10;
    case 'inch': return value * 25.4;
  }
}

/** Convert a value from mm to the given display unit */
export function fromMm(mm: number, unit: LengthUnit): number {
  switch (unit) {
    case 'mm': return mm;
    case 'cm': return mm / 10;
    case 'inch': return mm / 25.4;
  }
}

// ─── Types ───

export type BendMethod = 'air' | 'bottom' | 'coining' | 'custom';
export type DimensionConvention = 'bend-line' | 'outside';

export interface BendInput {
  /** Bend angle in degrees (included angle between legs) */
  angle: number;
  /** Inside bend radius in the input unit */
  radius: number;
  /** K-factor for this bend (0 < K ≤ 0.5) */
  kFactor: number;
}

export interface FlangeInput {
  /** Flange length in the input unit */
  length: number;
}

export interface FlatPatternInput {
  /** Unit system for all length inputs */
  unit: LengthUnit;
  /** Material thickness in the input unit */
  thickness: number;
  /** Dimension convention */
  dimensionConvention: DimensionConvention;
  /** Bending method (for reference/display) */
  bendMethod: BendMethod;
  /** Array of flange inputs (must have exactly bends.length + 1 entries) */
  flanges: FlangeInput[];
  /** Array of bend inputs */
  bends: BendInput[];
  /** Material name (optional, for display) */
  materialName?: string;
}

export interface BendResult {
  /** Bend index (0-based) */
  index: number;
  /** Bend angle in degrees */
  angle: number;
  /** Inside radius in mm */
  radius: number;
  /** K-factor used */
  kFactor: number;
  /** Bend allowance in mm */
  bendAllowance: number;
  /** Outside setback in mm */
  outsideSetback: number;
  /** Bend deduction in mm */
  bendDeduction: number;
}

export interface BendLinePosition {
  /** Bend index (0-based) */
  index: number;
  /** Position from the start of the developed blank in mm */
  position: number;
}

export interface FlatPatternResult {
  /** Total developed / flat pattern length in mm */
  developedLength: number;
  /** Sum of all flange lengths (in mm, as entered by user regardless of convention) */
  totalFlangeLength: number;
  /** Sum of all bend allowances in mm */
  totalBendAllowance: number;
  /** Sum of all bend deductions in mm */
  totalBendDeduction: number;
  /** Number of bends */
  bendCount: number;
  /** Number of flanges */
  flangeCount: number;
  /** Dimension convention used */
  dimensionConvention: DimensionConvention;
  /** Material thickness in mm */
  thickness: number;
  /** Per-bend breakdown */
  bends: BendResult[];
  /** Bend-line positions from blank start in mm */
  bendLinePositions: BendLinePosition[];
  /** Material name (if provided) */
  materialName?: string;
  /** Bend method used */
  bendMethod: BendMethod;
}

// ─── Validation ───

export interface ValidationError {
  field: string;
  message: string;
}

/**
 * Validate all flat pattern inputs.
 * Returns null if valid, or the first ValidationError found.
 */
export function validateInput(input: FlatPatternInput): ValidationError | null {
  // Thickness
  if (!isFinite(input.thickness) || input.thickness <= 0) {
    return { field: 'thickness', message: 'Material thickness must be greater than 0' };
  }

  // At least one bend
  if (!input.bends || input.bends.length === 0) {
    return { field: 'bends', message: 'At least one bend is required' };
  }

  // Flanges = bends + 1
  if (!input.flanges || input.flanges.length !== input.bends.length + 1) {
    return { field: 'flanges', message: 'Number of flanges must equal number of bends + 1' };
  }

  // Validate each flange
  for (let i = 0; i < input.flanges.length; i++) {
    const f = input.flanges[i];
    if (!isFinite(f.length) || f.length <= 0) {
      return { field: `flange_${i + 1}`, message: `Flange ${i + 1} length must be greater than 0` };
    }
  }

  // Validate each bend
  for (let i = 0; i < input.bends.length; i++) {
    const b = input.bends[i];
    if (!isFinite(b.angle) || b.angle <= 0) {
      return { field: `bend_${i + 1}_angle`, message: `Bend ${i + 1} angle must be greater than 0` };
    }
    if (b.angle > 180) {
      return { field: `bend_${i + 1}_angle`, message: `Bend ${i + 1} angle must not exceed 180°` };
    }
    if (!isFinite(b.radius) || b.radius <= 0) {
      return { field: `bend_${i + 1}_radius`, message: `Bend ${i + 1} inside radius must be greater than 0` };
    }
    if (!isFinite(b.kFactor) || b.kFactor <= 0 || b.kFactor > 0.5) {
      return { field: `bend_${i + 1}_kFactor`, message: `Bend ${i + 1} K-factor must be between 0 (exclusive) and 0.5 (inclusive)` };
    }
  }

  return null;
}

/**
 * Validate all inputs and return ALL errors (not just the first).
 */
export function validateAllInputs(input: FlatPatternInput): ValidationError[] {
  const errors: ValidationError[] = [];

  if (!isFinite(input.thickness) || input.thickness <= 0) {
    errors.push({ field: 'thickness', message: 'Material thickness must be greater than 0' });
  }

  if (!input.bends || input.bends.length === 0) {
    errors.push({ field: 'bends', message: 'At least one bend is required' });
  }

  if (!input.flanges || (input.bends && input.flanges.length !== input.bends.length + 1)) {
    errors.push({ field: 'flanges', message: 'Number of flanges must equal number of bends + 1' });
  }

  if (input.flanges) {
    for (let i = 0; i < input.flanges.length; i++) {
      const f = input.flanges[i];
      if (!isFinite(f.length) || f.length <= 0) {
        errors.push({ field: `flange_${i + 1}`, message: `Flange ${i + 1} length must be greater than 0` });
      }
    }
  }

  if (input.bends) {
    for (let i = 0; i < input.bends.length; i++) {
      const b = input.bends[i];
      if (!isFinite(b.angle) || b.angle <= 0) {
        errors.push({ field: `bend_${i + 1}_angle`, message: `Bend ${i + 1} angle must be greater than 0` });
      }
      if (b.angle > 180) {
        errors.push({ field: `bend_${i + 1}_angle`, message: `Bend ${i + 1} angle must not exceed 180°` });
      }
      if (!isFinite(b.radius) || b.radius <= 0) {
        errors.push({ field: `bend_${i + 1}_radius`, message: `Bend ${i + 1} inside radius must be greater than 0` });
      }
      if (!isFinite(b.kFactor) || b.kFactor <= 0 || b.kFactor > 0.5) {
        errors.push({ field: `bend_${i + 1}_kFactor`, message: `Bend ${i + 1} K-factor must be between 0 (exclusive) and 0.5 (inclusive)` });
      }
    }
  }

  return errors;
}

// ─── Core Formulas ───
// These are identical to the formulas in the existing Bend Allowance Calculator.

/**
 * Calculate bend allowance for a single bend.
 * BA = (π / 180) × θ × (R + K × T)
 *
 * @param angleDeg - Bend angle in degrees
 * @param radius - Inside bend radius (mm)
 * @param kFactor - K-factor (0 < K ≤ 0.5)
 * @param thickness - Material thickness (mm)
 */
export function calculateBendAllowance(angleDeg: number, radius: number, kFactor: number, thickness: number): number {
  return (Math.PI / 180) * angleDeg * (radius + kFactor * thickness);
}

/**
 * Calculate outside setback for a single bend.
 * OSSB = tan(θ / 2) × (R + T)
 *
 * @param angleDeg - Bend angle in degrees
 * @param radius - Inside bend radius (mm)
 * @param thickness - Material thickness (mm)
 */
export function calculateOutsideSetback(angleDeg: number, radius: number, thickness: number): number {
  return Math.tan((angleDeg * Math.PI / 180) / 2) * (radius + thickness);
}

/**
 * Calculate bend deduction for a single bend.
 * BD = 2 × OSSB − BA
 *
 * @param outsideSetback - OSSB value (mm)
 * @param bendAllowance - BA value (mm)
 */
export function calculateBendDeduction(outsideSetback: number, bendAllowance: number): number {
  return 2 * outsideSetback - bendAllowance;
}

// ─── K-Factor Presets ───

export const K_FACTOR_PRESETS: Record<Exclude<BendMethod, 'custom'>, number> = {
  air: 0.44,
  bottom: 0.42,
  coining: 0.33,
};

export function getDefaultKFactor(method: BendMethod): number | null {
  if (method === 'custom') return null;
  return K_FACTOR_PRESETS[method];
}

// ─── Main Calculation ───

/**
 * Calculate the full flat pattern / developed length for a multi-bend part.
 *
 * All inputs are converted to mm internally. Results are returned in mm.
 * The caller should convert results back to the display unit using fromMm().
 */
export function calculateFlatPattern(input: FlatPatternInput): FlatPatternResult {
  const error = validateInput(input);
  if (error) {
    throw new Error(`Validation failed: ${error.message} (field: ${error.field})`);
  }

  const unit = input.unit;
  const thicknessMm = toMm(input.thickness, unit);

  // Convert all flanges to mm
  const flangeLengthsMm = input.flanges.map(f => toMm(f.length, unit));

  // Calculate per-bend values
  const bendResults: BendResult[] = input.bends.map((bend, i) => {
    const radiusMm = toMm(bend.radius, unit);
    const ba = calculateBendAllowance(bend.angle, radiusMm, bend.kFactor, thicknessMm);
    const ossb = calculateOutsideSetback(bend.angle, radiusMm, thicknessMm);
    const bd = calculateBendDeduction(ossb, ba);

    return {
      index: i,
      angle: bend.angle,
      radius: radiusMm,
      kFactor: bend.kFactor,
      bendAllowance: ba,
      outsideSetback: ossb,
      bendDeduction: bd,
    };
  });

  // Sum values
  const totalFlangeLength = flangeLengthsMm.reduce((sum, l) => sum + l, 0);
  const totalBA = bendResults.reduce((sum, b) => sum + b.bendAllowance, 0);
  const totalBD = bendResults.reduce((sum, b) => sum + b.bendDeduction, 0);

  // Developed length depends on dimension convention
  let developedLength: number;
  if (input.dimensionConvention === 'bend-line') {
    // Bend-line dimensions: flanges measured between tangent lines
    // Developed Length = Σ flanges + Σ BA
    developedLength = totalFlangeLength + totalBA;
  } else {
    // Outside / apex dimensions: flanges measured to outside mold line
    // Developed Length = Σ flanges - Σ BD
    developedLength = totalFlangeLength - totalBD;
  }

  // Calculate bend-line positions from the start of the developed blank
  const bendLinePositions = calculateBendLinePositions(
    flangeLengthsMm,
    bendResults,
    input.dimensionConvention,
  );

  return {
    developedLength,
    totalFlangeLength,
    totalBendAllowance: totalBA,
    totalBendDeduction: totalBD,
    bendCount: input.bends.length,
    flangeCount: input.flanges.length,
    dimensionConvention: input.dimensionConvention,
    thickness: thicknessMm,
    bends: bendResults,
    bendLinePositions,
    materialName: input.materialName,
    bendMethod: input.bendMethod,
  };
}

// ─── Bend-Line Positions ───

/**
 * Calculate the position of each bend line from the start of the developed blank.
 *
 * For BEND-LINE convention:
 *   Position of bend i = sum of (flange lengths + bend allowances) before bend i
 *   First bend line = flange[0] length
 *   Second bend line = flange[0] + BA[0] + flange[1]
 *   etc.
 *
 * For OUTSIDE convention:
 *   The first flange contributes (flange[0] - OSSB[0]) to the flat.
 *   The intermediate segment between bend i and bend i+1 contributes
 *   (flange[i+1] - OSSB[i] - OSSB[i+1]) + BA[i] region.
 *   Position of bend i = sum of flat contributions up to that point.
 *
 *   More precisely:
 *   Position[0] = flange[0] - OSSB[0]
 *   Position[i] = Position[i-1] + BA[i-1] + flange[i] - OSSB[i-1] - OSSB[i]
 */
export function calculateBendLinePositions(
  flangeLengthsMm: number[],
  bendResults: BendResult[],
  convention: DimensionConvention,
): BendLinePosition[] {
  const positions: BendLinePosition[] = [];

  if (convention === 'bend-line') {
    // In bend-line convention, flanges are measured between tangent points.
    // The flat blank is: flange[0] | BA[0] | flange[1] | BA[1] | ... | flange[n]
    // Bend line i sits at the center of BA[i].
    // Position = flange[0] + sum(BA[0..i-1]) + sum(flange[1..i]) + BA[i]/2
    // Actually, the bend line is at the START of the bend zone:
    // Position[0] = flange[0]
    // Position[1] = flange[0] + BA[0] + flange[1]
    // Position[i] = sum(flange[0..i]) + sum(BA[0..i-1])
    let pos = 0;
    for (let i = 0; i < bendResults.length; i++) {
      // Add flange before this bend
      pos += flangeLengthsMm[i];
      positions.push({ index: i, position: pos });
      // Add the bend allowance (for next position calculation)
      pos += bendResults[i].bendAllowance;
    }
  } else {
    // Outside convention: flanges measured to the outside mold line.
    // The flat contribution of the first flange = flange[0] - OSSB[0]
    // Bend line 0 position = flange[0] - OSSB[0]
    // Then add BA[0], then the interior flange flat contribution:
    //   interior flange[i] flat = flange[i] - OSSB[i-1] - OSSB[i]
    // Bend line i position = previous position + BA[i-1] + (flange[i] - OSSB[i-1] - OSSB[i])
    let pos = 0;
    for (let i = 0; i < bendResults.length; i++) {
      if (i === 0) {
        // First bend: position = first flange - OSSB of first bend
        pos = flangeLengthsMm[0] - bendResults[0].outsideSetback;
      } else {
        // Subsequent bends: add BA of previous bend + interior flange contribution
        pos += bendResults[i - 1].bendAllowance + (flangeLengthsMm[i] - bendResults[i - 1].outsideSetback - bendResults[i].outsideSetback);
      }
      positions.push({ index: i, position: pos });
    }
  }

  return positions;
}

// ─── Formatting Utilities ───

/**
 * Format a dimension value for display. Avoids floating-point noise.
 * Uses 2 decimal places for mm/cm, 4 for inches.
 */
export function formatDimension(value: number, unit: LengthUnit): string {
  const converted = fromMm(value, unit);
  const decimals = unit === 'inch' ? 4 : 2;
  return converted.toFixed(decimals);
}

/**
 * Format an angle value for display.
 */
export function formatAngle(degrees: number): string {
  return Number.isInteger(degrees) ? `${degrees}°` : `${degrees.toFixed(2)}°`;
}

/**
 * Format a K-factor for display.
 */
export function formatKFactor(k: number): string {
  return k.toFixed(2);
}
