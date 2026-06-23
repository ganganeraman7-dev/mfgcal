/**
 * MfgCal Demo Data Constants
 * Realistic manufacturing data for 50+ customers, products, users.
 */

export const DEMO_COMPANY = { id: 'demo_company', code: 'MFGCAL', name: 'MfgCal Manufacturing Solutions Pvt Ltd', industry: 'automotive', gst: '27AABCM9876F1ZQ', city: 'Pune', state: 'Maharashtra', contact: 'Rajesh Kulkarni', email: 'rajesh@mfgcal-demo.com', phone: '+91-9876500001' };

export const DEMO_DEPARTMENTS = [
  { code: 'BD', name: 'Business Development' },
  { code: 'PD', name: 'Product Development' },
  { code: 'MFG_ENG', name: 'Manufacturing Engineering' },
  { code: 'TOOL_ENG', name: 'Tool Engineering' },
  { code: 'MATERIAL', name: 'Material' },
  { code: 'SOURCING', name: 'Sourcing' },
  { code: 'PRICING', name: 'Customer Pricing' },
  { code: 'MGMT', name: 'Management' },
  { code: 'ADMIN', name: 'Admin' },
];

export const DEMO_USERS = [
  { code: 'EMP001', first: 'Rahul', last: 'Sharma', dept: 'BD', email: 'rahul@mfgcal-demo.com' },
  { code: 'EMP002', first: 'Priya', last: 'Patel', dept: 'BD', email: 'priya@mfgcal-demo.com' },
  { code: 'EMP003', first: 'Amit', last: 'Kumar', dept: 'PD', email: 'amit@mfgcal-demo.com' },
  { code: 'EMP004', first: 'Neha', last: 'Joshi', dept: 'PD', email: 'neha@mfgcal-demo.com' },
  { code: 'EMP005', first: 'Vikas', last: 'Singh', dept: 'MFG_ENG', email: 'vikas@mfgcal-demo.com' },
  { code: 'EMP006', first: 'Sandeep', last: 'Verma', dept: 'TOOL_ENG', email: 'sandeep@mfgcal-demo.com' },
  { code: 'EMP007', first: 'Ankit', last: 'Shah', dept: 'MATERIAL', email: 'ankit@mfgcal-demo.com' },
  { code: 'EMP008', first: 'Kunal', last: 'Desai', dept: 'SOURCING', email: 'kunal@mfgcal-demo.com' },
  { code: 'EMP009', first: 'Rohit', last: 'Mehta', dept: 'PRICING', email: 'rohit@mfgcal-demo.com' },
  { code: 'EMP010', first: 'Anil', last: 'Kapoor', dept: 'MGMT', email: 'director@mfgcal-demo.com' },
  { code: 'EMP011', first: 'Suresh', last: 'Rao', dept: 'MGMT', email: 'planthead@mfgcal-demo.com' },
  { code: 'EMP012', first: 'Admin', last: 'User', dept: 'ADMIN', email: 'admin@mfgcal-demo.com' },
];

export const DEMO_CUSTOMERS: { name: string; type: string; industry: string; city: string; state: string }[] = [
  // OEMs (15)
  { name: 'Mercedes-Benz India', type: 'oem', industry: 'automotive', city: 'Pune', state: 'Maharashtra' },
  { name: 'Volkswagen India', type: 'oem', industry: 'automotive', city: 'Pune', state: 'Maharashtra' },
  { name: 'Skoda Auto India', type: 'oem', industry: 'automotive', city: 'Pune', state: 'Maharashtra' },
  { name: 'Tata Motors', type: 'oem', industry: 'automotive', city: 'Pune', state: 'Maharashtra' },
  { name: 'Mahindra & Mahindra', type: 'oem', industry: 'automotive', city: 'Mumbai', state: 'Maharashtra' },
  { name: 'Ashok Leyland', type: 'oem', industry: 'commercial_vehicle', city: 'Chennai', state: 'Tamil Nadu' },
  { name: 'Eicher Motors', type: 'oem', industry: 'commercial_vehicle', city: 'Gurugram', state: 'Haryana' },
  { name: 'Bajaj Auto', type: 'oem', industry: 'automotive', city: 'Pune', state: 'Maharashtra' },
  { name: 'Maruti Suzuki', type: 'oem', industry: 'automotive', city: 'Gurugram', state: 'Haryana' },
  { name: 'Hyundai Motor India', type: 'oem', industry: 'automotive', city: 'Chennai', state: 'Tamil Nadu' },
  { name: 'Kia India', type: 'oem', industry: 'automotive', city: 'Anantapur', state: 'Andhra Pradesh' },
  { name: 'MG Motor India', type: 'oem', industry: 'automotive', city: 'Halol', state: 'Gujarat' },
  { name: 'John Deere India', type: 'oem', industry: 'agriculture', city: 'Pune', state: 'Maharashtra' },
  { name: 'TAFE (Massey Ferguson)', type: 'oem', industry: 'agriculture', city: 'Chennai', state: 'Tamil Nadu' },
  { name: 'Alstom India', type: 'oem', industry: 'railway', city: 'Bangalore', state: 'Karnataka' },
  // Tier-1 (20)
  { name: 'Bosch India', type: 'tier1', industry: 'automotive', city: 'Bangalore', state: 'Karnataka' },
  { name: 'ZF Group India', type: 'tier1', industry: 'automotive', city: 'Pune', state: 'Maharashtra' },
  { name: 'Forvia (Faurecia)', type: 'tier1', industry: 'automotive', city: 'Pune', state: 'Maharashtra' },
  { name: 'Valeo India', type: 'tier1', industry: 'automotive', city: 'Chennai', state: 'Tamil Nadu' },
  { name: 'Magna International', type: 'tier1', industry: 'automotive', city: 'Pune', state: 'Maharashtra' },
  { name: 'Lear Corporation', type: 'tier1', industry: 'automotive', city: 'Pune', state: 'Maharashtra' },
  { name: 'Gestamp India', type: 'tier1', industry: 'automotive', city: 'Pune', state: 'Maharashtra' },
  { name: 'Brose India', type: 'tier1', industry: 'automotive', city: 'Pune', state: 'Maharashtra' },
  { name: 'Yazaki India', type: 'tier1', industry: 'automotive', city: 'Pune', state: 'Maharashtra' },
  { name: 'Motherson Group', type: 'tier1', industry: 'automotive', city: 'Noida', state: 'Uttar Pradesh' },
  { name: 'Continental Automotive', type: 'tier1', industry: 'automotive', city: 'Bangalore', state: 'Karnataka' },
  { name: 'Denso India', type: 'tier1', industry: 'automotive', city: 'Gurugram', state: 'Haryana' },
  { name: 'Aisin India', type: 'tier1', industry: 'automotive', city: 'Bangalore', state: 'Karnataka' },
  { name: 'Schaeffler India', type: 'tier1', industry: 'industrial', city: 'Pune', state: 'Maharashtra' },
  { name: 'SKF India', type: 'tier1', industry: 'industrial', city: 'Pune', state: 'Maharashtra' },
  { name: 'Minda Industries', type: 'tier1', industry: 'automotive', city: 'Gurugram', state: 'Haryana' },
  { name: 'Sona BLW Precision', type: 'tier1', industry: 'automotive', city: 'Gurugram', state: 'Haryana' },
  { name: 'Bharat Forge', type: 'tier1', industry: 'automotive', city: 'Pune', state: 'Maharashtra' },
  { name: 'Endurance Technologies', type: 'tier1', industry: 'automotive', city: 'Pune', state: 'Maharashtra' },
  { name: 'Sundaram Clayton', type: 'tier1', industry: 'automotive', city: 'Chennai', state: 'Tamil Nadu' },
  // Tier-2 (15)
  { name: 'Jay Engineering', type: 'tier2', industry: 'automotive', city: 'Pune', state: 'Maharashtra' },
  { name: 'Precision Auto Components', type: 'tier2', industry: 'automotive', city: 'Pune', state: 'Maharashtra' },
  { name: 'Sharda Motor Industries', type: 'tier2', industry: 'automotive', city: 'Noida', state: 'Uttar Pradesh' },
  { name: 'Steel Strips Wheels', type: 'tier2', industry: 'automotive', city: 'Chandigarh', state: 'Punjab' },
  { name: 'Suprajit Engineering', type: 'tier2', industry: 'automotive', city: 'Bangalore', state: 'Karnataka' },
  { name: 'Gabriel India', type: 'tier2', industry: 'automotive', city: 'Pune', state: 'Maharashtra' },
  { name: 'Jamna Auto Industries', type: 'tier2', industry: 'commercial_vehicle', city: 'Yamuna Nagar', state: 'Haryana' },
  { name: 'Alicon Castalloy', type: 'tier2', industry: 'automotive', city: 'Pune', state: 'Maharashtra' },
  { name: 'Sandhar Technologies', type: 'tier2', industry: 'automotive', city: 'Gurugram', state: 'Haryana' },
  { name: 'Lumax Industries', type: 'tier2', industry: 'automotive', city: 'Gurugram', state: 'Haryana' },
  { name: 'Setco Automotive', type: 'tier2', industry: 'commercial_vehicle', city: 'Ahmedabad', state: 'Gujarat' },
  { name: 'Sundaram Brake Linings', type: 'tier2', industry: 'automotive', city: 'Chennai', state: 'Tamil Nadu' },
  { name: 'Indo Toolings', type: 'tier2', industry: 'industrial', city: 'Pune', state: 'Maharashtra' },
  { name: 'Craftsman Automation', type: 'tier2', industry: 'industrial', city: 'Coimbatore', state: 'Tamil Nadu' },
  { name: 'Godrej Precision', type: 'tier2', industry: 'consumer', city: 'Mumbai', state: 'Maharashtra' },
];

export const PRODUCT_TYPES = ['press_part', 'welded_assembly', 'tubular_assembly', 'injection_molded', 'machined_component', 'casting', 'forging', 'tool', 'fixture', 'gauge'];
export const PROCESSES = ['press_parts', 'injection_molding', 'machining', 'fabrication', 'casting', 'tool_manufacturing', 'assembly', 'other'];
export const PRIORITIES = ['low', 'normal', 'high', 'critical'];
export const STATUSES = ['rfq_received', 'rfq_preparation', 'department_reviews', 'development_consolidation', 'pricing_review', 'management_review', 'quote_preparation', 'quote_submitted', 'won', 'lost', 'hold', 'cancelled'];

export const PART_NAMES = [
  'Front Bumper Bracket LH', 'Front Bumper Bracket RH', 'Door Hinge Upper', 'Door Hinge Lower',
  'Cross Member Assembly', 'Reinforcement Panel Front', 'A-Pillar Inner', 'B-Pillar Reinforcement',
  'Seat Cross Member', 'Floor Pan Reinforcement', 'Dash Panel Support', 'Engine Mounting Bracket',
  'Exhaust Hanger Bracket', 'Battery Tray Assembly', 'Suspension Tower Cap', 'Shock Absorber Mount',
  'Steering Column Bracket', 'Pedal Box Assembly', 'Wiper Motor Bracket', 'Headlamp Housing',
  'Fuel Filler Pipe Bracket', 'Spare Wheel Carrier', 'Tailgate Hinge', 'Bonnet Hinge Assembly',
  'Radiator Support Upper', 'Radiator Support Lower', 'Fender Bracket', 'Bumper Stay Front',
  'ECU Housing', 'Inverter Case', 'Motor Housing', 'Gearbox Cover',
  'Clutch Housing', 'Flywheel Housing', 'Oil Sump', 'Cylinder Head Cover',
  'Throttle Body Housing', 'ABS Module Bracket', 'Caliper Bracket', 'Rotor Shield',
];

export const REVISION_REASONS = ['Drawing change by customer', 'Volume revision', 'Tolerance tightened', 'Material specification updated', 'Commercial terms revised', 'Design change (weight reduction)', 'Process change requested'];
export const REJECTION_REASONS = ['Material not available in spec', 'Supplier capacity issue', 'Technical feasibility concern', 'Tool complexity too high', 'Commercially not viable'];
export const CLARIFICATION_REASONS = ['Drawing dimension unclear', 'Tolerance stack-up query', 'Material alternate needed', 'Supplier minimum order conflict', 'Surface finish specification missing'];
export const LOSS_CATEGORIES = ['price_too_high', 'technical_limitation', 'capacity_issue', 'competition', 'customer_cancelled', 'commercial_terms'];
