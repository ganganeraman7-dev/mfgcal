export interface Material {
  name: string;
  density: number;
  shearStrength: number; // MPa
}

export interface MaterialGroup {
  group: string;
  items: Material[];
}

export const materials: MaterialGroup[] = [
  { group: 'Carbon Steel', items: [
    { name: 'CRCA', density: 7850, shearStrength: 300 },
    { name: 'CR1', density: 7850, shearStrength: 300 },
    { name: 'CR2', density: 7850, shearStrength: 310 },
    { name: 'CR3', density: 7850, shearStrength: 320 },
    { name: 'CR4', density: 7850, shearStrength: 280 },
    { name: 'HR', density: 7850, shearStrength: 350 },
    { name: 'HRPO', density: 7850, shearStrength: 350 },
    { name: 'MS', density: 7850, shearStrength: 340 },
    { name: 'IS2062 E250', density: 7850, shearStrength: 360 },
    { name: 'IS2062 E350', density: 7850, shearStrength: 420 }
  ]},
  { group: 'Galvanized Steel', items: [
    { name: 'GI', density: 7850, shearStrength: 300 },
    { name: 'EG (Electro Galvanized)', density: 7850, shearStrength: 300 },
    { name: 'GA (Galvanneal)', density: 7850, shearStrength: 310 }
  ]},
  { group: 'Stainless Steel', items: [
    { name: 'SS201', density: 7930, shearStrength: 450 },
    { name: 'SS202', density: 7930, shearStrength: 450 },
    { name: 'SS301', density: 8000, shearStrength: 500 },
    { name: 'SS304', density: 8000, shearStrength: 505 },
    { name: 'SS304L', density: 8000, shearStrength: 490 },
    { name: 'SS316', density: 8000, shearStrength: 510 },
    { name: 'SS316L', density: 8000, shearStrength: 490 },
    { name: 'SS321', density: 8000, shearStrength: 500 },
    { name: 'SS409', density: 7750, shearStrength: 360 },
    { name: 'SS410', density: 7750, shearStrength: 380 },
    { name: 'SS430', density: 7750, shearStrength: 370 },
    { name: 'SS439', density: 7750, shearStrength: 360 },
    { name: 'SS441', density: 7750, shearStrength: 365 },
    { name: 'SS444', density: 7750, shearStrength: 370 }
  ]},
  { group: 'AHSS / Automotive Grades', items: [
    { name: 'HSLA340', density: 7850, shearStrength: 380 },
    { name: 'HSLA420', density: 7850, shearStrength: 440 },
    { name: 'HSLA550', density: 7850, shearStrength: 540 },
    { name: 'DP600', density: 7850, shearStrength: 510 },
    { name: 'DP780', density: 7850, shearStrength: 620 },
    { name: 'DP800', density: 7850, shearStrength: 640 },
    { name: 'DP980', density: 7850, shearStrength: 780 },
    { name: 'CR340LA', density: 7850, shearStrength: 380 },
    { name: 'HC340LA', density: 7850, shearStrength: 380 },
    { name: 'HC420LA', density: 7850, shearStrength: 440 }
  ]},
  { group: 'Aluminium', items: [
    { name: 'Al 1050', density: 2700, shearStrength: 75 },
    { name: 'Al 1100', density: 2710, shearStrength: 80 },
    { name: 'Al 3003', density: 2730, shearStrength: 110 },
    { name: 'Al 5052', density: 2680, shearStrength: 160 },
    { name: 'Al 5754', density: 2670, shearStrength: 150 },
    { name: 'Al 6061', density: 2700, shearStrength: 205 },
    { name: 'Al 6082', density: 2700, shearStrength: 210 }
  ]},
  { group: 'Copper & Brass', items: [
    { name: 'Copper', density: 8960, shearStrength: 220 },
    { name: 'Brass', density: 8500, shearStrength: 250 }
  ]},
  { group: 'Other Metals', items: [
    { name: 'Zinc', density: 7140, shearStrength: 150 },
    { name: 'Titanium', density: 4500, shearStrength: 550 },
    { name: 'Nickel', density: 8900, shearStrength: 370 }
  ]},
  { group: 'Custom', items: [
    { name: 'Custom Material', density: 0, shearStrength: 0 }
  ]}
];
