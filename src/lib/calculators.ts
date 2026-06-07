export interface Calculator {
  name: string;
  href: string;
  description: string;
}

export const calculators: Calculator[] = [
  { name: "Press Tonnage Calculator", href: "/press-tonnage-calculator", description: "Calculate press force for blanking, piercing, bending, and deep drawing operations." },
  { name: "Blanks Per Sheet Calculator", href: "/blanks-per-sheet-calculator", description: "Calculate blanks per sheet, material utilization, yield, and scrap percentage." },
  { name: "Coil Calculator", href: "/coil-calculator", description: "Comprehensive coil calculations for sheet metal processing and production planning." },
  { name: "Coil Weight Calculator", href: "/coil-weight-calculator", description: "Calculate coil weight from OD, ID, strip width, and material density." },
  { name: "Coil Thickness Calculator", href: "/coil-thickness-calculator", description: "Back-calculate strip thickness from coil weight, OD, ID, and width." },
  { name: "Coil Length Calculator", href: "/coil-length-calculator", description: "Determine total strip length from weight, thickness, and width." },
  { name: "Coil OD Calculator", href: "/coil-od-calculator", description: "Calculate outer diameter from weight, ID, width, and density." },
  { name: "Coil ID Calculator", href: "/coil-id-calculator", description: "Determine inner diameter for mandrel sizing and decoiler compatibility." },
  { name: "Coil Width Calculator", href: "/coil-width-calculator", description: "Calculate strip width from coil weight, OD, ID, and density." },
];
