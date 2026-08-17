/**
 * Springback Calculator — Core Calculation Engine
 *
 * Pure calculation functions with no DOM dependencies.
 * Uses the Gardiner elastic-perfectly-plastic analytical model.
 *
 * Model:
 *   x = (Ri × Sy) / (E × t)
 *   Ri / Rf = 4x³ − 3x + 1     (Gardiner radius relation)
 *   Ks = Ri / Rf                  (springback factor)
 *   θf = θi × Ks                  (final angle from arc-length conservation)
 *
 * Angle convention:
 *   This calculator uses the INCLUDED BEND ANGLE — the angle between
 *   the two formed sheet legs. A 90° bend means the legs form a right angle.
 *
 * IMPORTANT:
 *   The Gardiner model is an analytical approximation for elastic-perfectly-plastic
 *   materials. It does NOT account for strain hardening, Bauschinger effect,
 *   anisotropy, grain direction, tooling deformation, friction, or contact pressure.
 *   Results should be validated with test bends for production applications.
 *
 * References:
 *   Gardiner, F.J. (1957). "The Springback of Metals." Trans. ASME, 79, pp. 1–9.
 */

// ─── Unit System ───

export type LengthUnit = 'mm' | 'inch';
export type StressUnit = 'MPa' | 'GPa';

export function toMm(value: number, unit: LengthUnit): number {
  return unit === 'inch' ? value * 25.4 : value;
}

export function fromMm(mm: number, unit: LengthUnit): number {
  return unit === 'inch' ? mm / 25.4 : mm;
}

/** Convert stress to MPa for internal calculations */
export function toMPa(value: number, unit: StressUnit): number {
  return unit === 'GPa' ? value * 1000 : value;
}

/** Convert MPa to display unit */
export function fromMPa(mpa: number, unit: StressUnit): number {
  return unit === 'GPa' ? mpa / 1000 : mpa;
}

// ─── Validation ───

export interface ValidationError {
  field: string;
  message: string;
}

export interface ModelWarning {
  type: 'model_validity' | 'geometry' | 'process';
  message: string;
}

export interface ModeAInputs {
  thickness: number;
  initialRadius: number;
  initialAngle: number;
  yieldStrength: number;
  youngsModulus: number;
}

export interface ModeBInputs {
  thickness: number;
  initialRadius: number;
  targetFinalAngle: number;
  yieldStrength: number;
  youngsModulus: number;
}

export interface ModeCInputs {
  formingAngle: number;
  measuredFinalAngle: number;
}

export function validateModeA(inputs: ModeAInputs): ValidationError | null {
  if (inputs.thickness <= 0) {
    return { field: 'thickness', message: 'Material thickness must be greater than 0' };
  }
  if (inputs.initialRadius <= 0) {
    return { field: 'initialRadius', message: 'Initial bend radius must be greater than 0' };
  }
  if (inputs.initialAngle <= 0 || inputs.initialAngle >= 180) {
    return { field: 'initialAngle', message: 'Initial/forming bend angle must be between 0° and 180° (exclusive)' };
  }
  if (inputs.yieldStrength <= 0) {
    return { field: 'yieldStrength', message: 'Yield strength must be greater than 0' };
  }
  if (inputs.youngsModulus <= 0) {
    return { field: 'youngsModulus', message: "Young's modulus must be greater than 0" };
  }
  return null;
}

export function validateModeB(inputs: ModeBInputs): ValidationError | null {
  if (inputs.thickness <= 0) {
    return { field: 'thickness', message: 'Material thickness must be greater than 0' };
  }
  if (inputs.initialRadius <= 0) {
    return { field: 'initialRadius', message: 'Initial bend radius must be greater than 0' };
  }
  if (inputs.targetFinalAngle <= 0 || inputs.targetFinalAngle >= 180) {
    return { field: 'targetFinalAngle', message: 'Target final bend angle must be between 0° and 180° (exclusive)' };
  }
  if (inputs.yieldStrength <= 0) {
    return { field: 'yieldStrength', message: 'Yield strength must be greater than 0' };
  }
  if (inputs.youngsModulus <= 0) {
    return { field: 'youngsModulus', message: "Young's modulus must be greater than 0" };
  }
  return null;
}

export function validateModeC(inputs: ModeCInputs): ValidationError | null {
  if (inputs.formingAngle <= 0 || inputs.formingAngle >= 180) {
    return { field: 'formingAngle', message: 'Forming/tool angle must be between 0° and 180° (exclusive)' };
  }
  if (inputs.measuredFinalAngle <= 0 || inputs.measuredFinalAngle >= 180) {
    return { field: 'measuredFinalAngle', message: 'Measured final angle must be between 0° and 180° (exclusive)' };
  }
  return null;
}

// ─── Gardiner Model Core ───

/**
 * Calculate the dimensionless Gardiner parameter x.
 * x = (Ri × Sy) / (E × t)
 *
 * All inputs must be in consistent units:
 * - Ri and t in mm
 * - Sy and E in MPa
 */
export function calculateGardinerX(
  initialRadius: number,
  yieldStrength: number,
  youngsModulus: number,
  thickness: number
): number {
  return (initialRadius * yieldStrength) / (youngsModulus * thickness);
}

/**
 * Calculate the springback factor Ks using the Gardiner relation.
 * Ks = Ri/Rf = 4x³ − 3x + 1
 *
 * When Ks = 1, there is no angular springback.
 * When Ks < 1, the final angle is smaller than the forming angle (springback opens the bend).
 */
export function calculateSpringbackFactor(x: number): number {
  return 4 * Math.pow(x, 3) - 3 * x + 1;
}

/**
 * Check model validity and return warnings.
 * The Gardiner model assumes x < 1 for physical validity.
 * Practical engineering guidance suggests caution when x > 0.5.
 */
export function checkModelValidity(x: number): ModelWarning[] {
  const warnings: ModelWarning[] = [];

  if (x >= 1) {
    warnings.push({
      type: 'model_validity',
      message: 'The Gardiner parameter x ≥ 1. The analytical model is not valid for this material/geometry combination. The material may not yield under these conditions, or the radius/thickness ratio is outside the model domain.',
    });
  } else if (x > 0.5) {
    warnings.push({
      type: 'model_validity',
      message: 'The Gardiner parameter x > 0.5. The analytical model may produce less reliable results at this level. Treat the estimate with additional caution and validate with a test bend.',
    });
  }

  return warnings;
}

// ─── Mode A: Calculate Springback ───

export interface ModeAResults {
  /** Dimensionless Gardiner parameter */
  x: number;
  /** Springback factor Ks = Ri/Rf = θf/θi */
  springbackFactor: number;
  /** Final inside bend radius after springback (mm) */
  finalRadius: number;
  /** Final bend angle after springback (degrees) */
  finalAngle: number;
  /** Springback angle = initial angle − final angle (degrees) */
  springbackAngle: number;
  /** Radius recovery = final radius − initial radius (mm) */
  radiusRecovery: number;
  /** Model validity warnings */
  warnings: ModelWarning[];
}

/**
 * Mode A: Calculate springback from forming conditions.
 *
 * All length inputs must be in mm.
 * Stress inputs must be in MPa.
 * Angle input must be in degrees (included bend angle).
 */
export function calculateSpringback(inputs: ModeAInputs): ModeAResults {
  const { thickness, initialRadius, initialAngle, yieldStrength, youngsModulus } = inputs;

  // Calculate Gardiner parameter
  const x = calculateGardinerX(initialRadius, yieldStrength, youngsModulus, thickness);

  // Check model validity
  const warnings = checkModelValidity(x);

  // Calculate springback factor (Ks = Ri/Rf)
  const springbackFactor = calculateSpringbackFactor(x);

  // Calculate final radius: Rf = Ri / Ks
  const finalRadius = initialRadius / springbackFactor;

  // Final angle from arc-length conservation: θf = θi × Ks
  // (since Ri × θi = Rf × θf → θf = θi × Ri/Rf = θi × Ks)
  const finalAngle = initialAngle * springbackFactor;

  // Springback angle (positive means the bend opens up / angle decreases)
  const springbackAngle = initialAngle - finalAngle;

  // Radius recovery (radius increases after unloading)
  const radiusRecovery = finalRadius - initialRadius;

  return {
    x,
    springbackFactor,
    finalRadius,
    finalAngle,
    springbackAngle,
    radiusRecovery,
    warnings,
  };
}

// ─── Mode B: Calculate Bend Compensation ───

export interface ModeBResults {
  /** Dimensionless Gardiner parameter */
  x: number;
  /** Springback factor Ks */
  springbackFactor: number;
  /** Estimated springback angle (degrees) */
  estimatedSpringback: number;
  /** Recommended forming/overbend angle (degrees) */
  recommendedFormingAngle: number;
  /** Final radius after springback (mm) */
  finalRadius: number;
  /** Model validity warnings */
  warnings: ModelWarning[];
}

/**
 * Mode B: Calculate compensation (overbend) for a desired final angle.
 *
 * Given a target final angle, calculates the required forming angle
 * to compensate for springback.
 *
 * Since θf = θi × Ks, we need: θi = θf_target / Ks
 */
export function calculateCompensation(inputs: ModeBInputs): ModeBResults {
  const { thickness, initialRadius, targetFinalAngle, yieldStrength, youngsModulus } = inputs;

  // Calculate Gardiner parameter
  const x = calculateGardinerX(initialRadius, yieldStrength, youngsModulus, thickness);

  // Check model validity
  const warnings = checkModelValidity(x);

  // Calculate springback factor
  const springbackFactor = calculateSpringbackFactor(x);

  // Required forming angle: θi = target_θf / Ks
  const recommendedFormingAngle = targetFinalAngle / springbackFactor;

  // Estimated springback = forming angle − target final angle
  const estimatedSpringback = recommendedFormingAngle - targetFinalAngle;

  // Final radius after springback
  const finalRadius = initialRadius / springbackFactor;

  return {
    x,
    springbackFactor,
    estimatedSpringback,
    recommendedFormingAngle,
    finalRadius,
    warnings,
  };
}

// ─── Mode C: Check Measured Springback ───

export interface ModeCResults {
  /** Observed springback angle = forming angle − measured final angle (degrees) */
  observedSpringback: number;
  /** Observed springback factor Ks = measured final angle / forming angle */
  observedKs: number;
  /** Suggested next forming target for the same conditions (degrees) */
  suggestedFormingAngle: number;
}

/**
 * Mode C: Check measured/observed springback from a production test bend.
 *
 * Uses actual measured angles to determine real springback behavior.
 * This is often more useful than analytical estimates because it captures
 * actual material, tooling, and machine conditions.
 */
export function calculateMeasuredSpringback(inputs: ModeCInputs): ModeCResults {
  const { formingAngle, measuredFinalAngle } = inputs;

  // Observed springback
  const observedSpringback = formingAngle - measuredFinalAngle;

  // Observed Ks
  const observedKs = measuredFinalAngle / formingAngle;

  // Suggested forming angle to achieve the measured final angle as target
  // If user wants the measured final angle, they should form at the same angle
  // But if they want a different target, use the observed Ks:
  // Suggested forming = target / observedKs
  // For now, report the forming angle that would achieve the measured final angle
  // (which is what they already did), plus what forming angle would achieve 90°
  // as the most common target. Use the observedKs for compensation.
  const suggestedFormingAngle = formingAngle; // Same conditions produce same result

  return {
    observedSpringback,
    observedKs,
    suggestedFormingAngle,
  };
}

/**
 * Calculate the required forming angle for a specific target using observed Ks.
 * targetAngle / observedKs = required forming angle
 */
export function calculateFormingAngleFromObservedKs(targetAngle: number, observedKs: number): number {
  if (observedKs <= 0 || observedKs > 1) return targetAngle;
  return targetAngle / observedKs;
}

// ─── Formatting Utilities ───

/** Format a dimension value with appropriate decimal places */
export function formatDimension(value: number, unit: LengthUnit): string {
  if (unit === 'inch') {
    return value.toFixed(4);
  }
  if (value >= 100) return value.toFixed(2);
  return value.toFixed(3);
}

/** Format an angle with appropriate precision */
export function formatAngle(value: number): string {
  // Show enough precision to distinguish small springback
  if (Math.abs(value) < 0.01) return value.toFixed(4);
  if (Math.abs(value) < 0.1) return value.toFixed(3);
  if (Math.abs(value) < 1) return value.toFixed(3);
  return value.toFixed(2);
}

/** Format the springback factor Ks */
export function formatKs(value: number): string {
  return value.toFixed(6);
}

/** Format the Gardiner parameter x */
export function formatX(value: number): string {
  return value.toFixed(6);
}

/** Format a percentage */
export function formatPercentage(value: number): string {
  if (value === Math.floor(value)) return value.toFixed(0);
  if (value * 10 === Math.floor(value * 10)) return value.toFixed(1);
  return value.toFixed(2);
}
