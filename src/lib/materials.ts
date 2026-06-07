export interface Material {
  name: string;
  density: number;
}

export interface MaterialGroup {
  group: string;
  items: Material[];
}

export const materials: MaterialGroup[] = [
  { group: 'Carbon Steel', items: [
    { name: 'CRCA', density: 7850 }, { name: 'CR1', density: 7850 },
    { name: 'CR2', density: 7850 }, { name: 'CR3', density: 7850 },
    { name: 'CR4', density: 7850 }, { name: 'HR', density: 7850 },
    { name: 'HRPO', density: 7850 }, { name: 'MS', density: 7850 },
    { name: 'IS2062 E250', density: 7850 }, { name: 'IS2062 E350', density: 7850 }
  ]},
  { group: 'Galvanized Steel', items: [
    { name: 'GI', density: 7850 }, { name: 'EG (Electro Galvanized)', density: 7850 },
    { name: 'GA (Galvanneal)', density: 7850 }
  ]},
  { group: 'Stainless Steel', items: [
    { name: 'SS201', density: 7930 }, { name: 'SS202', density: 7930 },
    { name: 'SS301', density: 8000 }, { name: 'SS304', density: 8000 },
    { name: 'SS304L', density: 8000 }, { name: 'SS316', density: 8000 },
    { name: 'SS316L', density: 8000 }, { name: 'SS321', density: 8000 },
    { name: 'SS409', density: 7750 }, { name: 'SS410', density: 7750 },
    { name: 'SS430', density: 7750 }, { name: 'SS439', density: 7750 },
    { name: 'SS441', density: 7750 }, { name: 'SS444', density: 7750 }
  ]},
  { group: 'AHSS / Automotive Grades', items: [
    { name: 'HSLA340', density: 7850 }, { name: 'HSLA420', density: 7850 },
    { name: 'HSLA550', density: 7850 }, { name: 'DP600', density: 7850 },
    { name: 'DP780', density: 7850 }, { name: 'DP800', density: 7850 },
    { name: 'DP980', density: 7850 }, { name: 'CR340LA', density: 7850 },
    { name: 'HC340LA', density: 7850 }, { name: 'HC420LA', density: 7850 }
  ]},
  { group: 'Aluminium', items: [
    { name: 'Al 1050', density: 2700 }, { name: 'Al 1100', density: 2710 },
    { name: 'Al 3003', density: 2730 }, { name: 'Al 5052', density: 2680 },
    { name: 'Al 5754', density: 2670 }, { name: 'Al 6061', density: 2700 },
    { name: 'Al 6082', density: 2700 }
  ]},
  { group: 'Copper & Brass', items: [
    { name: 'Copper', density: 8960 }, { name: 'Brass', density: 8500 }
  ]},
  { group: 'Other Metals', items: [
    { name: 'Zinc', density: 7140 }, { name: 'Titanium', density: 4500 },
    { name: 'Nickel', density: 8900 }
  ]},
  { group: 'Custom', items: [
    { name: 'Custom Material', density: 0 }
  ]}
];
