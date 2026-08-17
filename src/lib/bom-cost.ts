/**
 * BOM Cost Calculator — Core Calculation Engine
 *
 * Pure calculation functions with no DOM dependencies.
 * Deterministic: inputs → formulas → outputs.
 *
 * Cost hierarchy:
 *   BOM Material Cost
 * + Direct Labour
 * + Machine Cost
 * + Outside Processing
 * + Tooling / Consumables
 * + Manufacturing Overhead
 * + Additional Costs
 * = Total Manufacturing / Product Cost
 *
 * Scrap/Yield method:
 *   Adjusted Quantity = Required Good Quantity / (1 − Scrap Rate)
 *   This is the yield-based approach used in manufacturing.
 *
 * Pricing:
 *   Gross Margin:  Selling Price = Cost / (1 − Margin)
 *   Markup:        Selling Price = Cost × (1 + Markup)
 */

// ─── Types ───

export type UOM = 'pcs' | 'kg' | 'g' | 'tonne' | 'm' | 'mm' | 'L' | 'set' | 'lot';

export const SUPPORTED_UOMS: UOM[] = ['pcs', 'kg', 'g', 'tonne', 'm', 'mm', 'L', 'set', 'lot'];

export type ScrapYieldMode = 'scrap' | 'yield';

export type OverheadMethod = 'per-unit' | 'percentage';
export type OverheadBase = 'material' | 'labour' | 'machine' | 'direct-manufacturing';

export type PricingMethod = 'margin' | 'markup';

// ─── Input Interfaces ───

export interface BOMComponent {
  name: string;
  partNumber?: string;
  description?: string;
  quantityPerUnit: number;
  uom: UOM;
  unitCost: number;
  scrapYieldMode: ScrapYieldMode;
  scrapYieldPercent: number; // 0–99.99 for scrap, 0.01–100 for yield
}

export interface LabourInput {
  hoursPerUnit: number;
  ratePerHour: number;
}

export interface MachineInput {
  hoursPerUnit: number;
  ratePerHour: number;
}

export interface OutsideProcess {
  name: string;
  costPerUnit: number;
}

export interface ToolingInput {
  toolingCost: number;
  amortizationQuantity: number;
}

export interface OverheadInput {
  method: OverheadMethod;
  value: number; // ₹/unit for per-unit, % for percentage
  base?: OverheadBase; // required when method is 'percentage'
}

export interface AdditionalCost {
  name: string;
  costPerUnit: number;
}

export interface PricingInput {
  method: PricingMethod;
  percent: number; // 0–99.99 for margin, >=0 for markup
}

export interface BOMCostInput {
  productionQuantity: number;
  components: BOMComponent[];
  labour?: LabourInput;
  machine?: MachineInput;
  outsideProcesses?: OutsideProcess[];
  tooling?: ToolingInput;
  overhead?: OverheadInput;
  additionalCosts?: AdditionalCost[];
  pricing?: PricingInput;
}

// ─── Output Interfaces ───

export interface BOMLineResult {
  name: string;
  partNumber?: string;
  description?: string;
  quantityPerUnit: number;
  uom: UOM;
  unitCost: number;
  scrapYieldMode: ScrapYieldMode;
  scrapYieldPercent: number;
  effectiveScrapPercent: number;
  adjustedQuantity: number;
  lineCost: number;
}

export interface CostBreakdownItem {
  category: string;
  amount: number;
  percentage: number;
}

export interface BOMCostResult {
  // Line-level detail
  lineResults: BOMLineResult[];

  // Material cost
  materialCostPerUnit: number;
  totalMaterialCost: number;

  // Manufacturing costs per unit
  labourCostPerUnit: number;
  machineCostPerUnit: number;
  outsideProcessingCostPerUnit: number;
  toolingCostPerUnit: number;
  overheadCostPerUnit: number;
  additionalCostPerUnit: number;

  // Totals
  totalCostPerUnit: number;
  totalProductionCost: number;

  // Cost breakdown
  breakdown: CostBreakdownItem[];

  // Pricing (optional, only if pricing input provided)
  pricing?: {
    method: PricingMethod;
    percent: number;
    sellingPricePerUnit: number;
    totalSalesValue: number;
    grossProfitPerUnit: number;
    totalGrossProfit: number;
  };

  // Production
  productionQuantity: number;
}

// ─── Validation ───

export interface ValidationError {
  field: string;
  message: string;
}

export function validateProductionQuantity(qty: number): ValidationError | null {
  if (!Number.isFinite(qty) || qty <= 0) {
    return { field: 'productionQuantity', message: 'Production quantity must be greater than 0' };
  }
  return null;
}

export function validateComponent(comp: BOMComponent, index: number): ValidationError | null {
  const prefix = `components[${index}]`;
  if (!comp.name || comp.name.trim() === '') {
    return { field: `${prefix}.name`, message: `Component ${index + 1}: Name is required` };
  }
  if (!Number.isFinite(comp.quantityPerUnit) || comp.quantityPerUnit < 0) {
    return { field: `${prefix}.quantityPerUnit`, message: `Component ${index + 1}: Quantity per unit must be >= 0` };
  }
  if (!Number.isFinite(comp.unitCost) || comp.unitCost < 0) {
    return { field: `${prefix}.unitCost`, message: `Component ${index + 1}: Unit cost must be >= 0` };
  }
  if (!Number.isFinite(comp.scrapYieldPercent) || comp.scrapYieldPercent < 0) {
    return { field: `${prefix}.scrapYieldPercent`, message: `Component ${index + 1}: Scrap/yield percentage must be >= 0` };
  }
  if (comp.scrapYieldMode === 'scrap' && comp.scrapYieldPercent >= 100) {
    return { field: `${prefix}.scrapYieldPercent`, message: `Component ${index + 1}: Scrap percentage must be less than 100%` };
  }
  if (comp.scrapYieldMode === 'yield' && comp.scrapYieldPercent <= 0) {
    return { field: `${prefix}.scrapYieldPercent`, message: `Component ${index + 1}: Yield percentage must be greater than 0%` };
  }
  if (comp.scrapYieldMode === 'yield' && comp.scrapYieldPercent > 100) {
    return { field: `${prefix}.scrapYieldPercent`, message: `Component ${index + 1}: Yield percentage must be <= 100%` };
  }
  return null;
}

export function validateLabour(input: LabourInput): ValidationError | null {
  if (!Number.isFinite(input.hoursPerUnit) || input.hoursPerUnit < 0) {
    return { field: 'labour.hoursPerUnit', message: 'Labour hours per unit must be >= 0' };
  }
  if (!Number.isFinite(input.ratePerHour) || input.ratePerHour < 0) {
    return { field: 'labour.ratePerHour', message: 'Labour rate per hour must be >= 0' };
  }
  return null;
}

export function validateMachine(input: MachineInput): ValidationError | null {
  if (!Number.isFinite(input.hoursPerUnit) || input.hoursPerUnit < 0) {
    return { field: 'machine.hoursPerUnit', message: 'Machine hours per unit must be >= 0' };
  }
  if (!Number.isFinite(input.ratePerHour) || input.ratePerHour < 0) {
    return { field: 'machine.ratePerHour', message: 'Machine rate per hour must be >= 0' };
  }
  return null;
}

export function validateOutsideProcess(proc: OutsideProcess, index: number): ValidationError | null {
  const prefix = `outsideProcesses[${index}]`;
  if (!proc.name || proc.name.trim() === '') {
    return { field: `${prefix}.name`, message: `Outside process ${index + 1}: Name is required` };
  }
  if (!Number.isFinite(proc.costPerUnit) || proc.costPerUnit < 0) {
    return { field: `${prefix}.costPerUnit`, message: `Outside process ${index + 1}: Cost per unit must be >= 0` };
  }
  return null;
}

export function validateTooling(input: ToolingInput): ValidationError | null {
  if (!Number.isFinite(input.toolingCost) || input.toolingCost < 0) {
    return { field: 'tooling.toolingCost', message: 'Tooling cost must be >= 0' };
  }
  if (!Number.isFinite(input.amortizationQuantity) || input.amortizationQuantity <= 0) {
    return { field: 'tooling.amortizationQuantity', message: 'Amortization quantity must be greater than 0' };
  }
  return null;
}

export function validateOverhead(input: OverheadInput): ValidationError | null {
  if (!Number.isFinite(input.value) || input.value < 0) {
    return { field: 'overhead.value', message: 'Overhead value must be >= 0' };
  }
  if (input.method === 'percentage' && !input.base) {
    return { field: 'overhead.base', message: 'Overhead base is required when using percentage method' };
  }
  return null;
}

export function validateAdditionalCost(cost: AdditionalCost, index: number): ValidationError | null {
  const prefix = `additionalCosts[${index}]`;
  if (!cost.name || cost.name.trim() === '') {
    return { field: `${prefix}.name`, message: `Additional cost ${index + 1}: Name is required` };
  }
  if (!Number.isFinite(cost.costPerUnit) || cost.costPerUnit < 0) {
    return { field: `${prefix}.costPerUnit`, message: `Additional cost ${index + 1}: Cost per unit must be >= 0` };
  }
  return null;
}

export function validatePricing(input: PricingInput): ValidationError | null {
  if (!Number.isFinite(input.percent) || input.percent < 0) {
    return { field: 'pricing.percent', message: 'Pricing percentage must be >= 0' };
  }
  if (input.method === 'margin' && input.percent >= 100) {
    return { field: 'pricing.percent', message: 'Gross margin must be less than 100%' };
  }
  return null;
}

/** Validate all inputs. Returns first error found or null. */
export function validateBOMCostInput(input: BOMCostInput): ValidationError | null {
  const qtyErr = validateProductionQuantity(input.productionQuantity);
  if (qtyErr) return qtyErr;

  if (!input.components || input.components.length === 0) {
    return { field: 'components', message: 'At least one BOM component is required' };
  }

  for (let i = 0; i < input.components.length; i++) {
    const err = validateComponent(input.components[i], i);
    if (err) return err;
  }

  if (input.labour) {
    const err = validateLabour(input.labour);
    if (err) return err;
  }

  if (input.machine) {
    const err = validateMachine(input.machine);
    if (err) return err;
  }

  if (input.outsideProcesses) {
    for (let i = 0; i < input.outsideProcesses.length; i++) {
      const err = validateOutsideProcess(input.outsideProcesses[i], i);
      if (err) return err;
    }
  }

  if (input.tooling) {
    const err = validateTooling(input.tooling);
    if (err) return err;
  }

  if (input.overhead) {
    const err = validateOverhead(input.overhead);
    if (err) return err;
  }

  if (input.additionalCosts) {
    for (let i = 0; i < input.additionalCosts.length; i++) {
      const err = validateAdditionalCost(input.additionalCosts[i], i);
      if (err) return err;
    }
  }

  if (input.pricing) {
    const err = validatePricing(input.pricing);
    if (err) return err;
  }

  return null;
}

// ─── Calculation Functions ───

/**
 * Calculate adjusted quantity based on scrap/yield.
 * Scrap mode: Adjusted = Required / (1 - ScrapRate)
 * Yield mode: Adjusted = Required / (YieldRate)
 */
export function calculateAdjustedQuantity(
  requiredQuantity: number,
  scrapYieldMode: ScrapYieldMode,
  scrapYieldPercent: number
): number {
  if (scrapYieldPercent === 0 && scrapYieldMode === 'scrap') return requiredQuantity;
  if (scrapYieldPercent === 100 && scrapYieldMode === 'yield') return requiredQuantity;

  if (scrapYieldMode === 'scrap') {
    // Yield = 1 - scrap rate
    const yieldFraction = 1 - scrapYieldPercent / 100;
    return requiredQuantity / yieldFraction;
  } else {
    // Yield mode: yield% directly
    const yieldFraction = scrapYieldPercent / 100;
    return requiredQuantity / yieldFraction;
  }
}

/**
 * Get effective scrap percentage (normalized to scrap% regardless of input mode)
 */
export function getEffectiveScrapPercent(mode: ScrapYieldMode, percent: number): number {
  if (mode === 'scrap') return percent;
  // yield mode: scrap = 100 - yield
  return 100 - percent;
}

/** Calculate a single BOM line cost (per finished unit) */
export function calculateLineCost(comp: BOMComponent): BOMLineResult {
  const effectiveScrap = getEffectiveScrapPercent(comp.scrapYieldMode, comp.scrapYieldPercent);
  const adjustedQuantity = calculateAdjustedQuantity(
    comp.quantityPerUnit,
    comp.scrapYieldMode,
    comp.scrapYieldPercent
  );
  const lineCost = adjustedQuantity * comp.unitCost;

  return {
    name: comp.name,
    partNumber: comp.partNumber,
    description: comp.description,
    quantityPerUnit: comp.quantityPerUnit,
    uom: comp.uom,
    unitCost: comp.unitCost,
    scrapYieldMode: comp.scrapYieldMode,
    scrapYieldPercent: comp.scrapYieldPercent,
    effectiveScrapPercent: effectiveScrap,
    adjustedQuantity,
    lineCost,
  };
}

/** Calculate labour cost per unit */
export function calculateLabourCost(input: LabourInput): number {
  return input.hoursPerUnit * input.ratePerHour;
}

/** Calculate machine cost per unit */
export function calculateMachineCost(input: MachineInput): number {
  return input.hoursPerUnit * input.ratePerHour;
}

/** Calculate total outside processing cost per unit */
export function calculateOutsideProcessingCost(processes: OutsideProcess[]): number {
  return processes.reduce((sum, p) => sum + p.costPerUnit, 0);
}

/** Calculate amortized tooling cost per unit */
export function calculateToolingCost(input: ToolingInput): number {
  return input.toolingCost / input.amortizationQuantity;
}

/** Calculate overhead cost per unit */
export function calculateOverheadCost(
  input: OverheadInput,
  materialCost: number,
  labourCost: number,
  machineCost: number
): number {
  if (input.method === 'per-unit') {
    return input.value;
  }

  // Percentage method
  const rate = input.value / 100;
  switch (input.base) {
    case 'material':
      return materialCost * rate;
    case 'labour':
      return labourCost * rate;
    case 'machine':
      return machineCost * rate;
    case 'direct-manufacturing':
      return (materialCost + labourCost + machineCost) * rate;
    default:
      return materialCost * rate; // fallback to material base
  }
}

/** Calculate total additional costs per unit */
export function calculateAdditionalCosts(costs: AdditionalCost[]): number {
  return costs.reduce((sum, c) => sum + c.costPerUnit, 0);
}

/** Calculate selling price from cost */
export function calculateSellingPrice(costPerUnit: number, pricing: PricingInput): number {
  if (pricing.method === 'margin') {
    // Selling Price = Cost / (1 - Margin)
    return costPerUnit / (1 - pricing.percent / 100);
  } else {
    // Selling Price = Cost × (1 + Markup)
    return costPerUnit * (1 + pricing.percent / 100);
  }
}

// ─── Main Calculation ───

/** Perform the complete BOM cost calculation */
export function calculateBOMCost(input: BOMCostInput): BOMCostResult {
  // Calculate line results
  const lineResults = input.components.map(comp => calculateLineCost(comp));

  // Material cost per unit = sum of all line costs
  const materialCostPerUnit = lineResults.reduce((sum, lr) => sum + lr.lineCost, 0);

  // Labour
  const labourCostPerUnit = input.labour
    ? calculateLabourCost(input.labour)
    : 0;

  // Machine
  const machineCostPerUnit = input.machine
    ? calculateMachineCost(input.machine)
    : 0;

  // Outside processing
  const outsideProcessingCostPerUnit = input.outsideProcesses && input.outsideProcesses.length > 0
    ? calculateOutsideProcessingCost(input.outsideProcesses)
    : 0;

  // Tooling
  const toolingCostPerUnit = input.tooling
    ? calculateToolingCost(input.tooling)
    : 0;

  // Overhead (depends on material, labour, machine costs)
  const overheadCostPerUnit = input.overhead
    ? calculateOverheadCost(input.overhead, materialCostPerUnit, labourCostPerUnit, machineCostPerUnit)
    : 0;

  // Additional costs
  const additionalCostPerUnit = input.additionalCosts && input.additionalCosts.length > 0
    ? calculateAdditionalCosts(input.additionalCosts)
    : 0;

  // Total cost per unit
  const totalCostPerUnit =
    materialCostPerUnit +
    labourCostPerUnit +
    machineCostPerUnit +
    outsideProcessingCostPerUnit +
    toolingCostPerUnit +
    overheadCostPerUnit +
    additionalCostPerUnit;

  // Total production cost
  const totalProductionCost = totalCostPerUnit * input.productionQuantity;

  // Total material cost
  const totalMaterialCost = materialCostPerUnit * input.productionQuantity;

  // Cost breakdown
  const breakdown: CostBreakdownItem[] = [];
  if (totalCostPerUnit > 0) {
    if (materialCostPerUnit > 0) {
      breakdown.push({ category: 'Material', amount: materialCostPerUnit, percentage: (materialCostPerUnit / totalCostPerUnit) * 100 });
    }
    if (labourCostPerUnit > 0) {
      breakdown.push({ category: 'Labour', amount: labourCostPerUnit, percentage: (labourCostPerUnit / totalCostPerUnit) * 100 });
    }
    if (machineCostPerUnit > 0) {
      breakdown.push({ category: 'Machine', amount: machineCostPerUnit, percentage: (machineCostPerUnit / totalCostPerUnit) * 100 });
    }
    if (outsideProcessingCostPerUnit > 0) {
      breakdown.push({ category: 'Outside Processing', amount: outsideProcessingCostPerUnit, percentage: (outsideProcessingCostPerUnit / totalCostPerUnit) * 100 });
    }
    if (toolingCostPerUnit > 0) {
      breakdown.push({ category: 'Tooling', amount: toolingCostPerUnit, percentage: (toolingCostPerUnit / totalCostPerUnit) * 100 });
    }
    if (overheadCostPerUnit > 0) {
      breakdown.push({ category: 'Overhead', amount: overheadCostPerUnit, percentage: (overheadCostPerUnit / totalCostPerUnit) * 100 });
    }
    if (additionalCostPerUnit > 0) {
      breakdown.push({ category: 'Additional Costs', amount: additionalCostPerUnit, percentage: (additionalCostPerUnit / totalCostPerUnit) * 100 });
    }
  }

  // Pricing
  let pricing: BOMCostResult['pricing'] = undefined;
  if (input.pricing && input.pricing.percent > 0) {
    const sellingPricePerUnit = calculateSellingPrice(totalCostPerUnit, input.pricing);
    const grossProfitPerUnit = sellingPricePerUnit - totalCostPerUnit;
    pricing = {
      method: input.pricing.method,
      percent: input.pricing.percent,
      sellingPricePerUnit,
      totalSalesValue: sellingPricePerUnit * input.productionQuantity,
      grossProfitPerUnit,
      totalGrossProfit: grossProfitPerUnit * input.productionQuantity,
    };
  }

  return {
    lineResults,
    materialCostPerUnit,
    totalMaterialCost,
    labourCostPerUnit,
    machineCostPerUnit,
    outsideProcessingCostPerUnit,
    toolingCostPerUnit,
    overheadCostPerUnit,
    additionalCostPerUnit,
    totalCostPerUnit,
    totalProductionCost,
    breakdown,
    pricing,
    productionQuantity: input.productionQuantity,
  };
}

// ─── Formatting Utilities ───

/** Format a number for display with appropriate precision */
export function formatCost(value: number): string {
  if (value === 0) return '0';
  if (Math.abs(value) >= 100) return value.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (Math.abs(value) >= 1) return value.toFixed(2);
  return value.toFixed(4);
}

/** Format a quantity for display */
export function formatQuantity(value: number): string {
  if (Number.isInteger(value)) return value.toLocaleString('en-IN');
  if (Math.abs(value) >= 100) return value.toLocaleString('en-IN', { maximumFractionDigits: 2 });
  return value.toFixed(4);
}

/** Format a percentage for display */
export function formatPercent(value: number): string {
  if (Number.isInteger(value)) return `${value}%`;
  return `${value.toFixed(2)}%`;
}
