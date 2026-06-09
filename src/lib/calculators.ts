export interface Calculator {
  name: string;
  href: string;
  description: string;
  category: "Sheet Metal" | "Material & Weight" | "Coil Tools" | "Costing";
}

export const calculators: Calculator[] = [
  { name: "Blanks Per Sheet Calculator", href: "/blanks-per-sheet-calculator/", description: "Calculate blanks per sheet, material utilization, yield, and scrap percentage.", category: "Sheet Metal" },
  { name: "Press Tonnage Calculator", href: "/press-tonnage-calculator/", description: "Calculate press force for blanking, piercing, bending, and deep drawing operations.", category: "Sheet Metal" },
  { name: "Bend Allowance Calculator", href: "/bend-allowance-calculator/", description: "Calculate bend allowance, bend deduction, outside setback, flat length, and K-factor for sheet metal bending.", category: "Sheet Metal" },

  { name: "Steel Weight Calculator", href: "/steel-weight-calculator/", description: "Calculate steel weight for plates, bars, pipes, tubes, angles, channels, and beams.", category: "Material & Weight" },
  { name: "Coil Weight Calculator", href: "/coil-weight-calculator/", description: "Calculate coil weight from OD, ID, strip width, and material density.", category: "Material & Weight" },
  { name: "Coil Thickness Calculator", href: "/coil-thickness-calculator/", description: "Back-calculate strip thickness from coil weight, OD, ID, and width.", category: "Coil Tools" },
  { name: "Coil Length Calculator", href: "/coil-length-calculator/", description: "Determine total strip length from weight, thickness, and width.", category: "Coil Tools" },
  { name: "Coil OD Calculator", href: "/coil-od-calculator/", description: "Calculate outer diameter from weight, ID, width, and density.", category: "Coil Tools" },
  { name: "Coil ID Calculator", href: "/coil-id-calculator/", description: "Determine inner diameter for mandrel sizing and decoiler compatibility.", category: "Coil Tools" },
  { name: "Coil Width Calculator", href: "/coil-width-calculator/", description: "Calculate strip width from coil weight, OD, ID, and density.", category: "Coil Tools" },
  { name: "Material Cost Calculator", href: "/material-cost-calculator/", description: "Calculate raw material cost, cost per part, scrap cost, and total batch cost for manufacturing.", category: "Costing" },
];

export const categories = ["Sheet Metal", "Material & Weight", "Coil Tools", "Costing"] as const;

export function getCalculatorsByCategory() {
  return categories
    .map(cat => ({ category: cat, items: calculators.filter(c => c.category === cat) }))
    .filter(g => g.items.length > 0);
}
