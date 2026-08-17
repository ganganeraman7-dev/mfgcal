/**
 * Cycle Time Calculator — Core Calculation Engine
 * 
 * Pure calculation functions with no DOM dependencies.
 * All time inputs are normalized to seconds before calculation.
 * 
 * Key distinction:
 * - Machine Cycle Time: time for one complete machine/process cycle
 * - Part Cycle Time: effective time per individual part (machine CT / parts per cycle)
 * - Production Rate: parts produced per unit time
 */

export type TimeUnit = 'seconds' | 'minutes' | 'hours';

// ─── Unit Conversion ───

/** Convert any time value to seconds */
export function toSeconds(value: number, unit: TimeUnit): number {
  switch (unit) {
    case 'seconds': return value;
    case 'minutes': return value * 60;
    case 'hours': return value * 3600;
  }
}

/** Convert seconds to a specified unit */
export function fromSeconds(seconds: number, unit: TimeUnit): number {
  switch (unit) {
    case 'seconds': return seconds;
    case 'minutes': return seconds / 60;
    case 'hours': return seconds / 3600;
  }
}

// ─── Validation ───

export interface ValidationError {
  field: string;
  message: string;
}

export function validateModeA(inputs: {
  totalProductionTime: number;
  totalPartsProduced: number;
  partsPerCycle: number;
}): ValidationError | null {
  if (inputs.totalProductionTime <= 0) return { field: 'totalProductionTime', message: 'Production time must be greater than 0' };
  if (inputs.totalPartsProduced <= 0) return { field: 'totalPartsProduced', message: 'Parts produced must be greater than 0' };
  if (inputs.partsPerCycle < 1) return { field: 'partsPerCycle', message: 'Parts per cycle must be at least 1' };
  return null;
}

export function validateModeB(inputs: {
  machineCycleTime: number;
  partsPerCycle: number;
  efficiency: number;
  plannedProductionTime: number;
  scrapRate: number;
}): ValidationError | null {
  if (inputs.machineCycleTime <= 0) return { field: 'machineCycleTime', message: 'Cycle time must be greater than 0' };
  if (inputs.partsPerCycle < 1) return { field: 'partsPerCycle', message: 'Parts per cycle must be at least 1' };
  if (inputs.efficiency <= 0 || inputs.efficiency > 100) return { field: 'efficiency', message: 'Efficiency must be between 0 and 100%' };
  if (inputs.plannedProductionTime <= 0) return { field: 'plannedProductionTime', message: 'Production time must be greater than 0' };
  if (inputs.scrapRate < 0 || inputs.scrapRate >= 100) return { field: 'scrapRate', message: 'Scrap rate must be between 0% and less than 100%' };
  return null;
}

export function validateModeC(inputs: {
  customerDemand: number;
  availableProductionTime: number;
  machineCycleTime: number;
  partsPerCycle: number;
  efficiency: number;
  scrapRate: number;
}): ValidationError | null {
  if (inputs.customerDemand <= 0) return { field: 'customerDemand', message: 'Customer demand must be greater than 0' };
  if (inputs.availableProductionTime <= 0) return { field: 'availableProductionTime', message: 'Available time must be greater than 0' };
  if (inputs.machineCycleTime <= 0) return { field: 'machineCycleTime', message: 'Cycle time must be greater than 0' };
  if (inputs.partsPerCycle < 1) return { field: 'partsPerCycle', message: 'Parts per cycle must be at least 1' };
  if (inputs.efficiency <= 0 || inputs.efficiency > 100) return { field: 'efficiency', message: 'Efficiency must be between 0 and 100%' };
  if (inputs.scrapRate < 0 || inputs.scrapRate >= 100) return { field: 'scrapRate', message: 'Scrap rate must be between 0% and less than 100%' };
  return null;
}

// ─── Mode A: Calculate Cycle Time ───

export interface ModeAInputs {
  totalProductionTime_s: number; // normalized to seconds
  totalPartsProduced: number;
  partsPerCycle: number;
}

export interface ModeAResults {
  machineCycleTime_s: number;
  partCycleTime_s: number;
  partsPerMinute: number;
  partsPerHour: number;
}

export function calculateModeA(inputs: ModeAInputs): ModeAResults {
  const totalCycles = inputs.totalPartsProduced / inputs.partsPerCycle;
  const machineCycleTime_s = inputs.totalProductionTime_s / totalCycles;
  const partCycleTime_s = machineCycleTime_s / inputs.partsPerCycle;
  const partsPerMinute = 60 / partCycleTime_s;
  const partsPerHour = 3600 / partCycleTime_s;

  return {
    machineCycleTime_s,
    partCycleTime_s,
    partsPerMinute,
    partsPerHour,
  };
}

// ─── Mode B: Calculate Production Output ───

export interface ModeBInputs {
  machineCycleTime_s: number; // normalized to seconds
  partsPerCycle: number;
  efficiency: number; // percentage 0-100
  plannedProductionTime_h: number; // normalized to hours
  scrapRate: number; // percentage 0-100
}

export interface ModeBResults {
  cyclesPerHour: number;
  grossPartsPerHour: number;
  effectivePartsPerHour: number;
  goodPartsPerHour: number;
  grossShiftOutput: number;
  effectiveShiftOutput: number;
  goodShiftOutput: number;
}

export function calculateModeB(inputs: ModeBInputs): ModeBResults {
  const cyclesPerHour = 3600 / inputs.machineCycleTime_s;
  const grossPartsPerHour = cyclesPerHour * inputs.partsPerCycle;
  const effectivePartsPerHour = grossPartsPerHour * (inputs.efficiency / 100);
  const goodPartsPerHour = effectivePartsPerHour * (1 - inputs.scrapRate / 100);
  const grossShiftOutput = grossPartsPerHour * inputs.plannedProductionTime_h;
  const effectiveShiftOutput = effectivePartsPerHour * inputs.plannedProductionTime_h;
  const goodShiftOutput = goodPartsPerHour * inputs.plannedProductionTime_h;

  return {
    cyclesPerHour,
    grossPartsPerHour,
    effectivePartsPerHour,
    goodPartsPerHour,
    grossShiftOutput,
    effectiveShiftOutput,
    goodShiftOutput,
  };
}

// ─── Mode C: Capacity & Takt Time ───

export interface ModeCInputs {
  customerDemand: number; // total parts required
  availableProductionTime_h: number; // normalized to hours
  machineCycleTime_s: number; // normalized to seconds
  partsPerCycle: number;
  efficiency: number; // percentage 0-100
  scrapRate: number; // percentage 0-100
}

export interface ModeCResults {
  taktTime_s: number;
  requiredPartsPerHour: number;
  cyclesPerHour: number;
  goodPartsPerHour: number;
  capacityDelta: number; // positive = surplus, negative = gap
  capacityUtilization: number; // percentage
  status: 'available' | 'gap';
}

export function calculateModeC(inputs: ModeCInputs): ModeCResults {
  const availableTime_s = inputs.availableProductionTime_h * 3600;
  const taktTime_s = availableTime_s / inputs.customerDemand;
  const requiredPartsPerHour = inputs.customerDemand / inputs.availableProductionTime_h;

  const cyclesPerHour = 3600 / inputs.machineCycleTime_s;
  const grossPartsPerHour = cyclesPerHour * inputs.partsPerCycle;
  const effectivePartsPerHour = grossPartsPerHour * (inputs.efficiency / 100);
  const goodPartsPerHour = effectivePartsPerHour * (1 - inputs.scrapRate / 100);

  const capacityDelta = goodPartsPerHour - requiredPartsPerHour;
  const capacityUtilization = (requiredPartsPerHour / goodPartsPerHour) * 100;

  return {
    taktTime_s,
    requiredPartsPerHour,
    cyclesPerHour,
    goodPartsPerHour,
    capacityDelta,
    capacityUtilization,
    status: capacityDelta >= 0 ? 'available' : 'gap',
  };
}

// ─── Formatting Utilities ───

/** Format a number with appropriate decimal places */
export function formatNumber(value: number, decimals: number = 2): string {
  if (value >= 10000) return Math.round(value).toLocaleString();
  if (value >= 100) return value.toFixed(1);
  if (value >= 1) return value.toFixed(decimals);
  return value.toFixed(Math.max(decimals, 3));
}

/** Format time in seconds to a human-readable string */
export function formatTime(seconds: number): string {
  if (seconds >= 3600) return `${formatNumber(seconds / 3600)} hours`;
  if (seconds >= 60) return `${formatNumber(seconds / 60)} min`;
  return `${formatNumber(seconds)} sec`;
}
