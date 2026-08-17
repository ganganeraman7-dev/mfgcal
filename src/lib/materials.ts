export interface Material {
  name: string;
  density: number;
  shearStrength: number; // MPa
  /** Yield strength in MPa. Optional — only populated where defensible reference data is available. */
  yieldStrength?: number;
  /** Young's modulus in MPa. Optional — only populated where defensible reference data is available. */
  youngsModulus?: number;
}

export interface MaterialGroup {
  group: string;
  items: Material[];
}

export const materials: MaterialGroup[] = [
  { group: 'Carbon Steel', items: [
    { name: 'CRCA', density: 7850, shearStrength: 300, yieldStrength: 250, youngsModulus: 210000 },
    { name: 'CR1', density: 7850, shearStrength: 300, yieldStrength: 250, youngsModulus: 210000 },
    { name: 'CR2', density: 7850, shearStrength: 310, yieldStrength: 260, youngsModulus: 210000 },
    { name: 'CR3', density: 7850, shearStrength: 320, yieldStrength: 270, youngsModulus: 210000 },
    { name: 'CR4', density: 7850, shearStrength: 280, yieldStrength: 230, youngsModulus: 210000 },
    { name: 'HR', density: 7850, shearStrength: 350, yieldStrength: 280, youngsModulus: 210000 },
    { name: 'HRPO', density: 7850, shearStrength: 350, yieldStrength: 280, youngsModulus: 210000 },
    { name: 'MS', density: 7850, shearStrength: 340, yieldStrength: 250, youngsModulus: 210000 },
    { name: 'IS2062 E250', density: 7850, shearStrength: 360, yieldStrength: 250, youngsModulus: 210000 },
    { name: 'IS2062 E350', density: 7850, shearStrength: 420, yieldStrength: 350, youngsModulus: 210000 }
  ]},
  { group: 'Galvanized Steel', items: [
    { name: 'GI', density: 7850, shearStrength: 300, yieldStrength: 250, youngsModulus: 210000 },
    { name: 'EG (Electro Galvanized)', density: 7850, shearStrength: 300, yieldStrength: 250, youngsModulus: 210000 },
    { name: 'GA (Galvanneal)', density: 7850, shearStrength: 310, yieldStrength: 260, youngsModulus: 210000 }
  ]},
  { group: 'Stainless Steel', items: [
    { name: 'SS201', density: 7930, shearStrength: 450, yieldStrength: 310, youngsModulus: 200000 },
    { name: 'SS202', density: 7930, shearStrength: 450, yieldStrength: 310, youngsModulus: 200000 },
    { name: 'SS301', density: 8000, shearStrength: 500, yieldStrength: 240, youngsModulus: 193000 },
    { name: 'SS304', density: 8000, shearStrength: 505, yieldStrength: 215, youngsModulus: 193000 },
    { name: 'SS304L', density: 8000, shearStrength: 490, yieldStrength: 200, youngsModulus: 193000 },
    { name: 'SS316', density: 8000, shearStrength: 510, yieldStrength: 220, youngsModulus: 193000 },
    { name: 'SS316L', density: 8000, shearStrength: 490, yieldStrength: 200, youngsModulus: 193000 },
    { name: 'SS321', density: 8000, shearStrength: 500, yieldStrength: 205, youngsModulus: 193000 },
    { name: 'SS409', density: 7750, shearStrength: 360, yieldStrength: 240, youngsModulus: 200000 },
    { name: 'SS410', density: 7750, shearStrength: 380, yieldStrength: 280, youngsModulus: 200000 },
    { name: 'SS430', density: 7750, shearStrength: 370, yieldStrength: 280, youngsModulus: 200000 },
    { name: 'SS439', density: 7750, shearStrength: 360, yieldStrength: 240, youngsModulus: 200000 },
    { name: 'SS441', density: 7750, shearStrength: 365, yieldStrength: 250, youngsModulus: 200000 },
    { name: 'SS444', density: 7750, shearStrength: 370, yieldStrength: 260, youngsModulus: 200000 }
  ]},
  { group: 'AHSS / Automotive Grades', items: [
    { name: 'HSLA340', density: 7850, shearStrength: 380, yieldStrength: 340, youngsModulus: 210000 },
    { name: 'HSLA420', density: 7850, shearStrength: 440, yieldStrength: 420, youngsModulus: 210000 },
    { name: 'HSLA550', density: 7850, shearStrength: 540, yieldStrength: 550, youngsModulus: 210000 },
    { name: 'DP600', density: 7850, shearStrength: 510, yieldStrength: 380, youngsModulus: 210000 },
    { name: 'DP780', density: 7850, shearStrength: 620, yieldStrength: 500, youngsModulus: 210000 },
    { name: 'DP800', density: 7850, shearStrength: 640, yieldStrength: 520, youngsModulus: 210000 },
    { name: 'DP980', density: 7850, shearStrength: 780, yieldStrength: 650, youngsModulus: 210000 },
    { name: 'CR340LA', density: 7850, shearStrength: 380, yieldStrength: 340, youngsModulus: 210000 },
    { name: 'HC340LA', density: 7850, shearStrength: 380, yieldStrength: 340, youngsModulus: 210000 },
    { name: 'HC420LA', density: 7850, shearStrength: 440, yieldStrength: 420, youngsModulus: 210000 }
  ]},
  { group: 'Aluminium', items: [
    { name: 'Al 1050', density: 2700, shearStrength: 75, yieldStrength: 85, youngsModulus: 69000 },
    { name: 'Al 1100', density: 2710, shearStrength: 80, yieldStrength: 95, youngsModulus: 69000 },
    { name: 'Al 3003', density: 2730, shearStrength: 110, yieldStrength: 145, youngsModulus: 69000 },
    { name: 'Al 5052', density: 2680, shearStrength: 160, yieldStrength: 193, youngsModulus: 70000 },
    { name: 'Al 5754', density: 2670, shearStrength: 150, yieldStrength: 180, youngsModulus: 69000 },
    { name: 'Al 6061', density: 2700, shearStrength: 205, yieldStrength: 276, youngsModulus: 69000 },
    { name: 'Al 6082', density: 2700, shearStrength: 210, yieldStrength: 260, youngsModulus: 70000 }
  ]},
  { group: 'Copper & Brass', items: [
    { name: 'Copper', density: 8960, shearStrength: 220, yieldStrength: 210, youngsModulus: 117000 },
    { name: 'Brass', density: 8500, shearStrength: 250, yieldStrength: 200, youngsModulus: 110000 }
  ]},
  { group: 'Other Metals', items: [
    { name: 'Zinc', density: 7140, shearStrength: 150 },
    { name: 'Titanium', density: 4500, shearStrength: 550, yieldStrength: 380, youngsModulus: 116000 },
    { name: 'Nickel', density: 8900, shearStrength: 370 }
  ]},
  { group: 'Custom', items: [
    { name: 'Custom Material', density: 0, shearStrength: 0 }
  ]}
];
