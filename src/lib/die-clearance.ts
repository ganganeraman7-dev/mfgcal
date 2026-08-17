/**
 * Die Clearance Calculator — Core Calculation Engine
 *
 * Pure calculation functions with no DOM dependencies.
 * All clearance percentages are PER SIDE by convention.
 *
 * Key distinction:
 * - Per-Side Clearance: clearance at each edge of the punch/die gap
 * - Total Clearance: combined clearance (2 × per-side)
 *
 * Formulas:
 * - Per-Side Clearance = Material Thickness × (Clearance % / 100)
 * - Total Clearance = 2 × Per-Side Clearance
 * - Piercing: Die Opening = Hole Size + Total Clearance (punch = hole size)
 * - Blanking: Punch Size = Blank Size − Total Clearance (die = blank size)
 *
 * Engineering references:
 * - MISUMI (per-side convention, 10% general reference)
 * - UniPunch (total convention — converted to per-side)
 * - Dayton Lamina (per-side convention, engineered clearance 10–14%+)
 * - Precision Punch & Tooling (per-side convention)
 */

// ─── Unit System ───

export type LengthUnit = 'mm' | 'inch';

export function toMm(value: number, unit: LengthUnit): number {
  return unit === 'inch' ? value * 25.4 : value;
}

export function fromMm(mm: number, unit: LengthUnit): number {
  return unit === 'inch' ? mm / 25.4 : mm;
}

// ─── Clearance Reference Mapping ───
//
// This layer maps materials from the canonical MfgCal Material Library
// (src/lib/materials.ts) to die clearance reference families.
//
// The mapping uses the Material Library's GROUP name to determine the
// clearance family. Individual material names are checked first (for
// future fine-grained mapping), then the group is used as fallback.
//
// Materials without a defensible clearance reference return null,
// allowing the UI to prompt for manual clearance entry.

export interface ClearanceReference {
  family: string;
  defaultClearance: number; // % per side
  range: { min: number; max: number }; // % per side
}

/**
 * Clearance reference families with defensible engineering data.
 *
 * Sources:
 * - Mild Steel: MISUMI (10% per side), UniPunch (20% total = 10% per side),
 *   Dayton (12–13% per side engineered/perforating)
 * - Aluminum: UniPunch (15% total = 7.5% per side),
 *   Dayton (9–11% per side for soft materials)
 * - Stainless Steel (Austenitic): UniPunch (25% total = 12.5% per side),
 *   Dayton (14% per side annealed stainless)
 * - Copper: Dayton (12–13% per side, CDA 110)
 * - Brass: Dayton (9–11% per side, grouped with soft materials)
 *
 * These are starting references only. Clearance recommendations vary
 * with material grade, thickness, strength/hardness, tooling design
 * and application.
 */
export const clearanceFamilies: Record<string, ClearanceReference> = {
  'mild_steel': {
    family: 'Mild Steel / Low Carbon',
    defaultClearance: 10,
    range: { min: 10, max: 13 },
  },
  'galvanized_steel': {
    family: 'Galvanized Steel',
    defaultClearance: 10,
    range: { min: 10, max: 13 },
  },
  'stainless_austenitic': {
    family: 'Stainless Steel (Austenitic)',
    defaultClearance: 12.5,
    range: { min: 12.5, max: 14 },
  },
  'stainless_ferritic': {
    family: 'Stainless Steel (Ferritic)',
    defaultClearance: 12.5,
    range: { min: 12.5, max: 14 },
  },
  'aluminium': {
    family: 'Aluminium (Soft)',
    defaultClearance: 9,
    range: { min: 7.5, max: 11 },
  },
  'copper': {
    family: 'Copper',
    defaultClearance: 12,
    range: { min: 12, max: 13 },
  },
  'brass': {
    family: 'Brass',
    defaultClearance: 10,
    range: { min: 9, max: 11 },
  },
};

/**
 * Maps a canonical Material Library GROUP name to a clearance family key.
 * Groups without defensible clearance data map to null.
 */
const groupToClearanceFamily: Record<string, string | null> = {
  'Carbon Steel': 'mild_steel',
  'Galvanized Steel': 'galvanized_steel',
  'Stainless Steel': 'stainless_austenitic', // default; individual materials may override
  'AHSS / Automotive Grades': null, // insufficient defensible textual data for V1
  'Aluminium': 'aluminium',
  'Copper & Brass': null, // resolved per-material below
  'Other Metals': null, // no defensible data for Zinc, Titanium, Nickel
  'Custom': null,
};

/**
 * Maps specific canonical material names to clearance family overrides.
 * Used when the group-level mapping is too broad.
 */
const materialNameOverrides: Record<string, string | null> = {
  // Stainless Steel — ferritic grades use a slightly different reference
  'SS409': 'stainless_ferritic',
  'SS410': 'stainless_ferritic',
  'SS430': 'stainless_ferritic',
  'SS439': 'stainless_ferritic',
  'SS441': 'stainless_ferritic',
  'SS444': 'stainless_ferritic',
  // Copper & Brass — resolved individually
  'Copper': 'copper',
  'Brass': 'brass',
};

/**
 * Look up the clearance reference for a material from the canonical library.
 *
 * @param materialName - The material name from the MfgCal Material Library
 * @param materialGroup - The group name from the MfgCal Material Library
 * @returns ClearanceReference if a defensible recommendation exists, null otherwise
 */
export function getClearanceReference(materialName: string, materialGroup: string): ClearanceReference | null {
  // Check material-specific override first
  const nameOverride = materialNameOverrides[materialName];
  if (nameOverride !== undefined) {
    return nameOverride ? clearanceFamilies[nameOverride] || null : null;
  }

  // Fall back to group mapping
  const familyKey = groupToClearanceFamily[materialGroup];
  if (!familyKey) return null;

  return clearanceFamilies[familyKey] || null;
}

/**
 * Get the material group for a given material name from the canonical library.
 * Utility for when only the name is available (e.g., from saved calculations).
 */
export function getMaterialGroup(materialName: string): string | null {
  // Import dynamically avoided — this function searches the materials structure
  // which is passed from the page context. For the pure lib, we provide this
  // helper that accepts the materials array.
  return null; // Resolved at page level using the imported materials array
}

// ─── Input Mode (Calculate Clearance sub-mode) ───

/** "What do you know?" selector inside Calculate Clearance mode */
export type InputMode = 'featureSize' | 'punchSize';

// ─── Validation ───

export interface ValidationError {
  field: string;
  message: string;
}

export type Operation = 'piercing' | 'blanking';

export interface CalculationInputs {
  thickness: number;
  clearancePct: number;
  dimension: number;
  operation: Operation;
}

/** Inputs for the new Punch Size input mode — piercing */
export interface PunchSizeInputs {
  thickness: number;
  clearancePct: number;
  punchSize: number;
  operation: 'piercing';
}

/** Inputs for the new Punch Size input mode — blanking (requires target blank size) */
export interface PunchSizeBlankingInputs {
  thickness: number;
  clearancePct: number;
  punchSize: number;
  targetBlankSize: number;
  operation: 'blanking';
}

export interface ReverseCheckInputs {
  punchSize: number;
  dieOpening: number;
  thickness: number;
}

export function validateCalculation(inputs: CalculationInputs): ValidationError | null {
  if (inputs.thickness <= 0) {
    return { field: 'thickness', message: 'Material thickness must be greater than 0' };
  }
  if (inputs.clearancePct <= 0) {
    return { field: 'clearancePct', message: 'Clearance percentage must be greater than 0' };
  }
  if (inputs.clearancePct > 50) {
    return { field: 'clearancePct', message: 'Clearance percentage exceeds 50% per side — verify this is correct' };
  }
  if (inputs.dimension <= 0) {
    return { field: 'dimension', message: 'Feature dimension must be greater than 0' };
  }

  // Blanking safety check: blank must be larger than total clearance
  if (inputs.operation === 'blanking') {
    const totalClearance = 2 * inputs.thickness * (inputs.clearancePct / 100);
    if (inputs.dimension <= totalClearance) {
      return {
        field: 'dimension',
        message: 'The blank dimension must be greater than the total punch-to-die clearance for this calculation. Reduce clearance percentage or increase blank size.',
      };
    }
  }

  return null;
}

/** Validate punch size mode — piercing */
export function validatePunchSizeInputs(inputs: PunchSizeInputs): ValidationError | null {
  if (inputs.thickness <= 0) {
    return { field: 'thickness', message: 'Material thickness must be greater than 0' };
  }
  if (inputs.clearancePct <= 0) {
    return { field: 'clearancePct', message: 'Clearance percentage must be greater than 0' };
  }
  if (inputs.clearancePct > 50) {
    return { field: 'clearancePct', message: 'Clearance percentage exceeds 50% per side — verify this is correct' };
  }
  if (inputs.punchSize <= 0) {
    return { field: 'punchSize', message: 'Punch size must be greater than 0' };
  }
  return null;
}

/** Validate punch size mode — blanking (requires target blank size) */
export function validatePunchSizeBlankingInputs(inputs: PunchSizeBlankingInputs): ValidationError | null {
  if (inputs.thickness <= 0) {
    return { field: 'thickness', message: 'Material thickness must be greater than 0' };
  }
  if (inputs.clearancePct <= 0) {
    return { field: 'clearancePct', message: 'Clearance percentage must be greater than 0' };
  }
  if (inputs.clearancePct > 50) {
    return { field: 'clearancePct', message: 'Clearance percentage exceeds 50% per side — verify this is correct' };
  }
  if (inputs.punchSize <= 0) {
    return { field: 'punchSize', message: 'Punch size must be greater than 0' };
  }
  if (inputs.targetBlankSize <= 0) {
    return { field: 'targetBlankSize', message: 'Target blank/part size must be greater than 0' };
  }
  // Blank must be larger than total clearance
  const totalClearance = 2 * inputs.thickness * (inputs.clearancePct / 100);
  if (inputs.targetBlankSize <= totalClearance) {
    return {
      field: 'targetBlankSize',
      message: 'The target blank dimension must be greater than the total punch-to-die clearance for this calculation.',
    };
  }
  return null;
}

export function validateReverseCheck(inputs: ReverseCheckInputs): ValidationError | null {
  if (inputs.punchSize <= 0) {
    return { field: 'punchSize', message: 'Punch size must be greater than 0' };
  }
  if (inputs.dieOpening <= 0) {
    return { field: 'dieOpening', message: 'Die opening must be greater than 0' };
  }
  if (inputs.thickness <= 0) {
    return { field: 'thickness', message: 'Material thickness must be greater than 0' };
  }
  if (inputs.dieOpening <= inputs.punchSize) {
    return { field: 'dieOpening', message: 'Die opening must be larger than punch size' };
  }
  return null;
}

// ─── Core Calculations ───

/** Calculate per-side clearance in the same unit as thickness */
export function calculatePerSideClearance(thickness: number, clearancePct: number): number {
  return thickness * (clearancePct / 100);
}

/** Calculate total clearance (both sides) */
export function calculateTotalClearance(thickness: number, clearancePct: number): number {
  return 2 * calculatePerSideClearance(thickness, clearancePct);
}

export interface PiercingResult {
  perSideClearance: number;
  totalClearance: number;
  punchSize: number;
  dieOpening: number;
}

/**
 * Piercing: Punch controls the hole size.
 * Punch = required hole size.
 * Die opening = hole size + total clearance.
 */
export function calculatePiercing(thickness: number, clearancePct: number, holeSize: number): PiercingResult {
  const perSideClearance = calculatePerSideClearance(thickness, clearancePct);
  const totalClearance = 2 * perSideClearance;
  return {
    perSideClearance,
    totalClearance,
    punchSize: holeSize,
    dieOpening: holeSize + totalClearance,
  };
}

export interface BlankingResult {
  perSideClearance: number;
  totalClearance: number;
  punchSize: number;
  dieOpening: number;
}

/**
 * Blanking: Die controls the blank/part size.
 * Die opening = required blank size.
 * Punch = blank size − total clearance.
 */
export function calculateBlanking(thickness: number, clearancePct: number, blankSize: number): BlankingResult {
  const perSideClearance = calculatePerSideClearance(thickness, clearancePct);
  const totalClearance = 2 * perSideClearance;
  return {
    perSideClearance,
    totalClearance,
    punchSize: blankSize - totalClearance,
    dieOpening: blankSize,
  };
}

export interface ReverseCheckResult {
  totalClearance: number;
  perSideClearance: number;
  clearancePercentage: number;
}

// ─── Punch Size Mode Calculations ───

export interface PunchSizePiercingResult {
  perSideClearance: number;
  totalClearance: number;
  punchSize: number;
  dieOpening: number;
}

/**
 * Piercing from Punch Size: User already knows the punch dimension.
 * Punch defines the hole size, die opening = punch + total clearance.
 */
export function calculatePiercingFromPunch(thickness: number, clearancePct: number, punchSize: number): PunchSizePiercingResult {
  const perSideClearance = calculatePerSideClearance(thickness, clearancePct);
  const totalClearance = 2 * perSideClearance;
  return {
    perSideClearance,
    totalClearance,
    punchSize,
    dieOpening: punchSize + totalClearance,
  };
}

export interface PunchSizeBlankingResult {
  perSideClearance: number;
  totalClearance: number;
  punchSize: number;
  dieOpening: number;
  targetBlankSize: number;
  calculatedPunchSize: number;
  mismatch: boolean;
  mismatchDelta: number;
}

/** Tolerance for punch size mismatch warning (0.001 mm or equiv) */
const PUNCH_MISMATCH_TOLERANCE = 0.001;

/**
 * Blanking from Punch Size: User knows punch size and target blank size.
 * Die opening = target blank size.
 * Calculated punch = die opening − total clearance.
 * If entered punch ≠ calculated punch → mismatch warning.
 */
export function calculateBlankingFromPunch(
  thickness: number,
  clearancePct: number,
  punchSize: number,
  targetBlankSize: number
): PunchSizeBlankingResult {
  const perSideClearance = calculatePerSideClearance(thickness, clearancePct);
  const totalClearance = 2 * perSideClearance;
  const dieOpening = targetBlankSize;
  const calculatedPunchSize = dieOpening - totalClearance;
  const mismatchDelta = Math.abs(punchSize - calculatedPunchSize);
  const mismatch = mismatchDelta > PUNCH_MISMATCH_TOLERANCE;

  return {
    perSideClearance,
    totalClearance,
    punchSize,
    dieOpening,
    targetBlankSize,
    calculatedPunchSize,
    mismatch,
    mismatchDelta,
  };
}

/**
 * Reverse Check: Determine actual clearance from existing tooling dimensions.
 * Total clearance = die opening − punch size.
 * Per-side clearance = total clearance / 2.
 * Clearance % = (per-side clearance / thickness) × 100.
 */
export function calculateReverseCheck(punchSize: number, dieOpening: number, thickness: number): ReverseCheckResult {
  const totalClearance = dieOpening - punchSize;
  const perSideClearance = totalClearance / 2;
  const clearancePercentage = (perSideClearance / thickness) * 100;
  return {
    totalClearance,
    perSideClearance,
    clearancePercentage,
  };
}

// ─── Formatting Utilities ───

/** Format a dimension value with appropriate decimal places */
export function formatDimension(value: number, unit: LengthUnit): string {
  if (unit === 'inch') {
    // Inches: show 4 decimal places for precision
    return value.toFixed(4);
  }
  // mm: show 3 decimal places
  if (value >= 100) return value.toFixed(2);
  return value.toFixed(3);
}

/** Format a percentage with appropriate precision */
export function formatPercentage(value: number): string {
  if (value === Math.floor(value)) return value.toFixed(0);
  if (value * 10 === Math.floor(value * 10)) return value.toFixed(1);
  return value.toFixed(2);
}
