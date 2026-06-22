globalThis.process ??= {}; globalThis.process.env ??= {};
const INDUSTRIES = [
  "Automotive",
  "Aerospace & Defense",
  "Industrial Equipment",
  "Electronics Manufacturing",
  "Electrical Equipment",
  "Railways",
  "Medical Devices",
  "Consumer Products",
  "Packaging",
  "Construction Equipment",
  "Agriculture Equipment",
  "Energy & Power",
  "General Manufacturing",
  "Other"
];
const COMPANY_TYPES = [
  "OEM",
  "Tier-1 Supplier",
  "Tier-2 Supplier",
  "Tier-3 Supplier",
  "Contract Manufacturer",
  "Job Shop",
  "Engineering Services",
  "Trading Company",
  "Distributor",
  "Other"
];
const MANUFACTURING_PROCESSES = [
  "Sheet Metal",
  "Press Shop",
  "Laser Cutting",
  "Turret Punching",
  "Bending",
  "Welding",
  "Fabrication",
  "CNC Turning",
  "CNC Milling",
  "VMC Machining",
  "Tool Room",
  "Injection Molding",
  "Blow Molding",
  "Die Casting",
  "Gravity Casting",
  "Forging",
  "Heat Treatment",
  "Powder Coating",
  "Painting",
  "Assembly",
  "Wire Harness",
  "Electronics Assembly",
  "PCB Assembly",
  "Extrusion",
  "Rubber Molding",
  "Fastener Manufacturing",
  "Packaging",
  "Other"
];

export { COMPANY_TYPES as C, INDUSTRIES as I, MANUFACTURING_PROCESSES as M };
