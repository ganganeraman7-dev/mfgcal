// Production-quality demo data seed for MfgCal RFQ Tracker
// Company: Precision Manufacturing Solutions Pvt Ltd, Pune

const DEMO_USER = {
  id: 'demo-user-precision-mfg',
  email: 'rajesh.patil@precisionmfg.in',
  name: 'Rajesh Patil',
  company: 'Precision Manufacturing Solutions Pvt Ltd',
};

const CUSTOMERS = [
  { company: 'Tata Auto Components', contact: 'Suresh Deshmukh', email: 'suresh.deshmukh@tataauto.com', phone: '+91 98765 43210', location: 'Pune' },
  { company: 'Mahindra Engineering', contact: 'Priya Sharma', email: 'priya.sharma@mahindra.com', phone: '+91 98234 56789', location: 'Nashik' },
  { company: 'Bharat Forge', contact: 'Vikram Kulkarni', email: 'vikram.kulkarni@bharatforge.com', phone: '+91 99876 54321', location: 'Pune' },
  { company: 'Cummins India', contact: 'Anand Joshi', email: 'anand.joshi@cummins.com', phone: '+91 98123 45678', location: 'Phaltan' },
  { company: 'JCB India', contact: 'Rahul Mehta', email: 'rahul.mehta@jcb.com', phone: '+91 97654 32109', location: 'Pune' },
  { company: 'Atlas Copco', contact: 'Sneha Naik', email: 'sneha.naik@atlascopco.com', phone: '+91 96543 21098', location: 'Pune' },
  { company: 'Emerson', contact: 'Manoj Kumar', email: 'manoj.kumar@emerson.com', phone: '+91 95432 10987', location: 'Pune' },
  { company: 'John Deere', contact: 'Amit Deshpande', email: 'amit.deshpande@deere.com', phone: '+91 94321 09876', location: 'Pune' },
  { company: 'Schneider Electric', contact: 'Kavita Rane', email: 'kavita.rane@se.com', phone: '+91 93210 98765', location: 'Nashik' },
  { company: 'Thermax', contact: 'Nitin Patil', email: 'nitin.patil@thermax.com', phone: '+91 92109 87654', location: 'Pune' },
  { company: 'Endress+Hauser', contact: 'Deepak Sawant', email: 'deepak.sawant@endress.com', phone: '+91 91098 76543', location: 'Aurangabad' },
  { company: 'KSB Pumps', contact: 'Sanjay Bhosale', email: 'sanjay.bhosale@ksb.com', phone: '+91 90987 65432', location: 'Pune' },
  { company: 'SKF India', contact: 'Pooja Jadhav', email: 'pooja.jadhav@skf.com', phone: '+91 89876 54321', location: 'Pune' },
  { company: 'Siemens', contact: 'Ravi Shinde', email: 'ravi.shinde@siemens.com', phone: '+91 88765 43210', location: 'Aurangabad' },
  { company: 'Wilo Mather & Platt', contact: 'Ashish Chavan', email: 'ashish.chavan@wilo.com', phone: '+91 87654 32109', location: 'Pune' },
  { company: 'Kirloskar Brothers', contact: 'Sachin Gaikwad', email: 'sachin.gaikwad@kirloskar.com', phone: '+91 86543 21098', location: 'Pune' },
  { company: 'Alfa Laval', contact: 'Meera Desai', email: 'meera.desai@alfalaval.com', phone: '+91 85432 10987', location: 'Pune' },
  { company: 'Honeywell', contact: 'Pranav Kale', email: 'pranav.kale@honeywell.com', phone: '+91 84321 09876', location: 'Pune' },
  { company: 'ABB India', contact: 'Nisha Pawar', email: 'nisha.pawar@abb.com', phone: '+91 83210 98765', location: 'Nashik' },
  { company: 'Bosch', contact: 'Vikas Mane', email: 'vikas.mane@bosch.com', phone: '+91 82109 87654', location: 'Pune' },
  { company: 'Parker Hannifin', contact: 'Swati Phadke', email: 'swati.phadke@parker.com', phone: '+91 81098 76543', location: 'Mumbai' },
  { company: 'Danfoss', contact: 'Arun Shirke', email: 'arun.shirke@danfoss.com', phone: '+91 80987 65432', location: 'Chennai' },
  { company: 'Grundfos', contact: 'Rekha Thakur', email: 'rekha.thakur@grundfos.com', phone: '+91 79876 54321', location: 'Chennai' },
  { company: 'Flowserve', contact: 'Ganesh Tambe', email: 'ganesh.tambe@flowserve.com', phone: '+91 78765 43210', location: 'Pune' },
  { company: 'Eaton', contact: 'Manisha Londhe', email: 'manisha.londhe@eaton.com', phone: '+91 77654 32109', location: 'Pune' },
];

const PARTS = [
  { name: 'Motor Mount Bracket', category: 'Brackets', material: 'MS', thickness: 3.0 },
  { name: 'Control Panel Enclosure', category: 'Enclosures', material: 'CRCA', thickness: 1.2 },
  { name: 'Battery Tray Assembly', category: 'Assemblies', material: 'MS', thickness: 2.0 },
  { name: 'Hydraulic Cover Plate', category: 'Panels', material: 'SS304', thickness: 4.0 },
  { name: 'Support Frame', category: 'Frames', material: 'MS', thickness: 6.0 },
  { name: 'Sensor Mount', category: 'Mountings', material: 'Aluminium 6061', thickness: 1.5 },
  { name: 'Machine Guard', category: 'Enclosures', material: 'MS', thickness: 1.5 },
  { name: 'Electrical Cabinet', category: 'Enclosures', material: 'CRCA', thickness: 1.2 },
  { name: 'Pump Housing', category: 'Machined Components', material: 'SS316', thickness: 8.0 },
  { name: 'Cooling Fan Bracket', category: 'Brackets', material: 'GI', thickness: 1.0 },
  { name: 'Base Plate Assembly', category: 'Assemblies', material: 'MS', thickness: 12.0 },
  { name: 'Inspection Fixture', category: 'Precision Parts', material: 'MS', thickness: 10.0 },
  { name: 'Welded Chassis Bracket', category: 'Weldments', material: 'MS', thickness: 4.0 },
  { name: 'Mounting Channel', category: 'Fabricated Structures', material: 'GI', thickness: 2.0 },
  { name: 'Terminal Box Cover', category: 'Panels', material: 'CRCA', thickness: 0.8 },
  { name: 'Transmission Housing', category: 'Machined Components', material: 'Aluminium 5052', thickness: 6.0 },
  { name: 'Heat Sink Plate', category: 'Panels', material: 'Aluminium 6061', thickness: 4.0 },
  { name: 'Drive Shaft Bracket', category: 'Brackets', material: 'MS', thickness: 8.0 },
  { name: 'Valve Body Housing', category: 'Machined Components', material: 'SS304', thickness: 10.0 },
  { name: 'Instrument Panel', category: 'Panels', material: 'CRCA', thickness: 1.0 },
  { name: 'Gearbox Cover', category: 'Machined Components', material: 'Aluminium 5052', thickness: 8.0 },
  { name: 'Exhaust Shield Plate', category: 'Panels', material: 'SS304', thickness: 2.0 },
  { name: 'Wiring Harness Tray', category: 'Fabricated Structures', material: 'GI', thickness: 1.2 },
  { name: 'Compressor Mount Frame', category: 'Frames', material: 'MS', thickness: 6.0 },
  { name: 'Actuator Bracket', category: 'Brackets', material: 'SS316', thickness: 3.0 },
  { name: 'Relay Panel Enclosure', category: 'Enclosures', material: 'CRCA', thickness: 1.5 },
  { name: 'Filter Housing', category: 'Machined Components', material: 'SS304', thickness: 4.0 },
  { name: 'Crane Hook Plate', category: 'Fabricated Structures', material: 'MS', thickness: 12.0 },
  { name: 'PLC Cabinet', category: 'Enclosures', material: 'CRCA', thickness: 1.2 },
  { name: 'Rotor End Shield', category: 'Precision Parts', material: 'MS', thickness: 6.0 },
  { name: 'Bearing Housing Cap', category: 'Machined Components', material: 'SS304', thickness: 8.0 },
  { name: 'Cable Tray Support', category: 'Fabricated Structures', material: 'GI', thickness: 2.0 },
  { name: 'Flange Adapter Plate', category: 'Precision Parts', material: 'SS316', thickness: 6.0 },
  { name: 'Servo Motor Bracket', category: 'Brackets', material: 'Aluminium 6061', thickness: 4.0 },
  { name: 'Condenser Frame', category: 'Frames', material: 'SS304', thickness: 3.0 },
  { name: 'Junction Box Enclosure', category: 'Enclosures', material: 'CRCA', thickness: 1.0 },
  { name: 'Spindle Guard', category: 'Enclosures', material: 'MS', thickness: 2.0 },
  { name: 'Impeller Cover Plate', category: 'Machined Components', material: 'SS316', thickness: 4.0 },
  { name: 'Pneumatic Manifold Block', category: 'Machined Components', material: 'Aluminium 6061', thickness: 10.0 },
  { name: 'Transformer Mount', category: 'Mountings', material: 'MS', thickness: 4.0 },
];

const PROJECTS = [
  { name: 'Tata EV Component Program', customer: 0, desc: 'Electric vehicle battery tray and motor mount components' },
  { name: 'Mahindra Tractor Upgrade', customer: 1, desc: 'Sheet metal components for new tractor series' },
  { name: 'Bharat Forge Press Line', customer: 2, desc: 'Guards and enclosures for forging press line' },
  { name: 'Cummins Generator Set', customer: 3, desc: 'Enclosures and brackets for genset platform' },
  { name: 'JCB Excavator Series', customer: 4, desc: 'Structural brackets and hydraulic covers' },
  { name: 'Atlas Copco Compressor', customer: 5, desc: 'Frame and housing components for compressor units' },
  { name: 'Emerson Control Systems', customer: 6, desc: 'Control panel enclosures and cable management' },
  { name: 'John Deere Harvester', customer: 7, desc: 'Fabricated structures and mounting assemblies' },
  { name: 'Schneider Switchgear', customer: 8, desc: 'Electrical cabinets and panel enclosures' },
  { name: 'Thermax Boiler Components', customer: 9, desc: 'Heat shields and support frames' },
  { name: 'Endress Instrument Housing', customer: 10, desc: 'Precision housings for flow instruments' },
  { name: 'KSB Pump Assembly', customer: 11, desc: 'Pump housing and impeller components' },
  { name: 'SKF Bearing Assembly', customer: 12, desc: 'Bearing housing caps and seal plates' },
  { name: 'Siemens Motor Frame', customer: 13, desc: 'Motor end shields and rotor components' },
  { name: 'Wilo Pump Platform', customer: 14, desc: 'Base plates and mounting structures' },
  { name: 'Kirloskar Valve Program', customer: 15, desc: 'Valve body housings and flange plates' },
  { name: 'Alfa Laval Heat Exchanger', customer: 16, desc: 'Plate and frame components' },
  { name: 'Honeywell Automation', customer: 17, desc: 'PLC cabinets and instrument enclosures' },
];

const RFQ_SOURCES = ['Email', 'Customer Portal', 'Existing Customer', 'Sales Team', 'Website Inquiry', 'Referral'];
const PRIORITIES = ['low', 'medium', 'high', 'critical'];
const STATUSES = ['new', 'reviewing', 'costing', 'quote_sent', 'won', 'lost'];
const STATUS_WEIGHTS = [15, 37, 30, 30, 30, 8]; // sums to 150
const BIZ_PRIORITIES = ['low', 'normal', 'normal', 'strategic', 'key_account'];
const RFQ_TYPES = ['single_part', 'single_part', 'single_part', 'assembly', 'assembly', 'project_rfq'];

function seededRandom(seed: number) {
  let s = seed;
  return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
}

function daysAgo(n: number): string {
  const d = new Date(); d.setDate(d.getDate() - n);
  return d.toISOString().slice(0, 10);
}

function daysFromNow(n: number): string {
  const d = new Date(); d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
}

function datetimeAgo(n: number, hours = 0): string {
  const d = new Date(); d.setDate(d.getDate() - n); d.setHours(d.getHours() - hours);
  return d.toISOString().replace('T', ' ').slice(0, 19);
}

function generateRfqs(rand: () => number) {
  const rfqs: any[] = [];
  let statusIdx = 0;
  const statusList: string[] = [];
  STATUSES.forEach((s, i) => { for (let j = 0; j < STATUS_WEIGHTS[i]; j++) statusList.push(s); });

  for (let i = 0; i < 150; i++) {
    const num = 1001 + i;
    const custIdx = Math.floor(rand() * CUSTOMERS.length);
    const partIdx = Math.floor(rand() * PARTS.length);
    const part = PARTS[partIdx];
    const status = statusList[i];
    const priority = PRIORITIES[Math.floor(rand() * 4)];
    const rfqType = RFQ_TYPES[Math.floor(rand() * RFQ_TYPES.length)];
    const source = RFQ_SOURCES[Math.floor(rand() * RFQ_SOURCES.length)];
    const bizPriority = BIZ_PRIORITIES[Math.floor(rand() * BIZ_PRIORITIES.length)];

    const qty = [50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000][Math.floor(rand() * 10)];
    const basePrice = part.thickness * (part.material.includes('SS') ? 120 : part.material.includes('Aluminium') ? 85 : 35) + (rand() * 200 + 50);
    const value = Math.round(qty * basePrice);
    const targetPrice = Math.round(basePrice * (0.85 + rand() * 0.1));
    const winProb = status === 'won' ? 100 : status === 'lost' ? 0 : Math.round(20 + rand() * 70);

    // Timeline: spread RFQs over last 90 days
    const createdDaysAgo = Math.floor(rand() * 90);
    const dueOffset = status === 'won' || status === 'lost' ? -Math.floor(rand() * 30) : Math.floor(rand() * 30) - 5;
    const dueDateStr = daysFromNow(dueOffset);
    const createdDate = daysAgo(createdDaysAgo);
    const followUpOffset = Math.floor(rand() * 14) + 1;

    const has2d = rand() > 0.2 ? 1 : 0;
    const has3d = rand() > 0.5 ? 1 : 0;
    const hasStep = has3d && rand() > 0.3 ? 1 : 0;
    const hasDxf = part.category === 'Brackets' || part.category === 'Panels' || rand() > 0.5 ? 1 : 0;

    const projectIdx = custIdx < PROJECTS.length ? custIdx : null;
    const customerRfqNum = `${CUSTOMERS[custIdx].company.split(' ')[0].toUpperCase().slice(0, 4)}-${2026}-${Math.floor(rand() * 9000 + 1000)}`;

    rfqs.push({
      rfq_number: `RFQ-2026-${num}`,
      customer_idx: custIdx,
      project_idx: projectIdx !== null && rand() > 0.4 ? projectIdx : null,
      rfq_type: rfqType,
      rfq_source: source,
      customer_rfq_number: customerRfqNum,
      customer_location: CUSTOMERS[custIdx].location,
      part_name: part.name,
      product_category: part.category,
      product_number: `PN-${String(partIdx + 1).padStart(4, '0')}-${String.fromCharCode(65 + Math.floor(rand() * 3))}`,
      material: part.material,
      thickness: part.thickness,
      quantity: qty,
      quantity_unit: 'pieces',
      due_date: dueDateStr,
      priority,
      status,
      estimated_value: value,
      currency_code: 'INR',
      target_price: targetPrice,
      win_probability: winProb,
      business_priority: bizPriority,
      follow_up_date: daysFromNow(followUpOffset),
      rfq_received_date: createdDate,
      quote_submission_due_date: dueDateStr,
      customer_decision_date: daysFromNow(dueOffset + 14),
      sop_date: daysFromNow(dueOffset + 90),
      expected_award_date: daysFromNow(dueOffset + 7),
      drawing_2d_available: has2d,
      drawing_3d_available: has3d,
      step_file_available: hasStep,
      dxf_file_available: hasDxf,
      created_at: datetimeAgo(createdDaysAgo, Math.floor(rand() * 12)),
      notes: null,
    });
  }
  return rfqs;
}

function generateActivities(rfqs: any[], rand: () => number) {
  const activities: any[] = [];
  const types = [
    { type: 'created', desc: (r: any) => `RFQ ${r.rfq_number} created for ${CUSTOMERS[r.customer_idx].company}` },
    { type: 'status_changed', desc: (r: any) => `Status updated to "${r.status}" for ${r.rfq_number}` },
    { type: 'quote_sent', desc: (r: any) => `Quote submitted for ${r.rfq_number} — ₹${(r.estimated_value / 100000).toFixed(1)}L` },
    { type: 'follow_up', desc: (r: any) => `Follow-up sent for ${r.rfq_number} to ${CUSTOMERS[r.customer_idx].contact}` },
    { type: 'reminder', desc: (r: any) => `Reminder email sent for ${r.rfq_number}` },
    { type: 'won', desc: (r: any) => `RFQ ${r.rfq_number} marked as Won — ${CUSTOMERS[r.customer_idx].company}` },
    { type: 'lost', desc: (r: any) => `RFQ ${r.rfq_number} marked as Lost` },
    { type: 'review', desc: (r: any) => `Engineering review completed for ${r.rfq_number}` },
    { type: 'updated', desc: (r: any) => `Material cost updated for ${r.rfq_number}` },
    { type: 'revision', desc: (r: any) => `Customer requested revision for ${r.rfq_number}` },
  ];

  rfqs.forEach((r, i) => {
    // Every RFQ gets a "created" activity
    activities.push({ type: 'created', entity_type: 'rfq', description: types[0].desc(r), created_at: r.created_at });

    // Status-related activities
    if (r.status === 'won') {
      activities.push({ type: 'won', entity_type: 'rfq', description: types[5].desc(r), created_at: datetimeAgo(Math.floor(rand() * 10), Math.floor(rand() * 8)) });
    } else if (r.status === 'lost') {
      activities.push({ type: 'lost', entity_type: 'rfq', description: types[6].desc(r), created_at: datetimeAgo(Math.floor(rand() * 15), Math.floor(rand() * 8)) });
    } else if (r.status === 'quote_sent') {
      activities.push({ type: 'quote_sent', entity_type: 'rfq', description: types[2].desc(r), created_at: datetimeAgo(Math.floor(rand() * 20), Math.floor(rand() * 8)) });
    }

    // Random additional activities
    if (rand() > 0.5) {
      const t = types[Math.floor(rand() * types.length)];
      activities.push({ type: t.type, entity_type: 'rfq', description: t.desc(r), created_at: datetimeAgo(Math.floor(rand() * 30), Math.floor(rand() * 12)) });
    }
  });

  // Sort by date descending
  activities.sort((a, b) => b.created_at.localeCompare(a.created_at));
  return activities.slice(0, 300); // Keep 300 most recent
}

function generateAttachments(rfqs: any[], rand: () => number) {
  const attachments: any[] = [];
  const extensions = ['pdf', 'step', 'dxf', 'pdf', 'pdf'];
  const suffixes = ['_RevA', '_RevB', '_RevC', '_Layout', '_Assembly', '_Detail', '_Specification'];

  rfqs.forEach((r, idx) => {
    if (rand() > 0.4) {
      const partSlug = r.part_name.replace(/\s+/g, '_');
      const ext = extensions[Math.floor(rand() * extensions.length)];
      const suffix = suffixes[Math.floor(rand() * suffixes.length)];
      attachments.push({
        rfq_idx: idx,
        file_name: `${partSlug}${suffix}.${ext}`,
        file_type: ext === 'pdf' ? 'application/pdf' : ext === 'step' ? 'model/step' : 'application/dxf',
        file_size: Math.floor(rand() * 5000000 + 100000),
        created_at: r.created_at,
      });
    }
    if (rand() > 0.7) {
      attachments.push({
        rfq_idx: idx,
        file_name: `Customer_Drawing_${r.rfq_number.replace('RFQ-', '')}.pdf`,
        file_type: 'application/pdf',
        file_size: Math.floor(rand() * 3000000 + 200000),
        created_at: r.created_at,
      });
    }
  });
  return attachments;
}

export async function seedDemoData(db: D1Database): Promise<{ success: boolean; message: string }> {
  const rand = seededRandom(42);

  // Check if demo user already exists
  const existing = await db.prepare('SELECT id FROM users WHERE id = ?').bind(DEMO_USER.id).first();
  if (existing) {
    // Wipe existing demo data
    await db.batch([
      db.prepare('DELETE FROM activity WHERE user_id = ?').bind(DEMO_USER.id),
      db.prepare('DELETE FROM rfq_attachments WHERE user_id = ?').bind(DEMO_USER.id),
      db.prepare('DELETE FROM rfq_child_parts WHERE rfq_id IN (SELECT id FROM rfqs WHERE user_id = ?)').bind(DEMO_USER.id),
      db.prepare('DELETE FROM rfq_program_volumes WHERE rfq_id IN (SELECT id FROM rfqs WHERE user_id = ?)').bind(DEMO_USER.id),
      db.prepare('DELETE FROM reminders WHERE user_id = ?').bind(DEMO_USER.id),
      db.prepare('DELETE FROM notes WHERE user_id = ?').bind(DEMO_USER.id),
      db.prepare('DELETE FROM saved_calculations WHERE user_id = ?').bind(DEMO_USER.id),
      db.prepare('DELETE FROM rfqs WHERE user_id = ?').bind(DEMO_USER.id),
      db.prepare('DELETE FROM projects WHERE user_id = ?').bind(DEMO_USER.id),
      db.prepare('DELETE FROM customers WHERE user_id = ?').bind(DEMO_USER.id),
      db.prepare('DELETE FROM notifications WHERE user_id = ?').bind(DEMO_USER.id),
      db.prepare('DELETE FROM sessions WHERE user_id = ?').bind(DEMO_USER.id),
      db.prepare('DELETE FROM user_settings WHERE user_id = ?').bind(DEMO_USER.id),
      db.prepare('DELETE FROM users WHERE id = ?').bind(DEMO_USER.id),
    ]);
  }

  // Create demo user (password: "demo1234")
  // Pre-computed PBKDF2 hash for "demo1234"
  const encoder = new TextEncoder();
  const salt = new Uint8Array([10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 110, 120, 130, 140, 150, 160]);
  const keyMaterial = await crypto.subtle.importKey('raw', encoder.encode('demo1234'), 'PBKDF2', false, ['deriveBits']);
  const hash = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: 100000, hash: 'SHA-256' }, keyMaterial, 256);
  const saltHex = Array.from(salt).map(b => b.toString(16).padStart(2, '0')).join('');
  const hashHex = Array.from(new Uint8Array(hash)).map(b => b.toString(16).padStart(2, '0')).join('');
  const passwordHash = `${saltHex}:${hashHex}`;

  await db.prepare('INSERT INTO users (id, email, password_hash, name, company) VALUES (?, ?, ?, ?, ?)')
    .bind(DEMO_USER.id, DEMO_USER.email, passwordHash, DEMO_USER.name, DEMO_USER.company).run();
  await db.prepare('INSERT INTO user_settings (user_id, default_currency) VALUES (?, ?)').bind(DEMO_USER.id, 'INR').run();

  // Create customers
  const customerIds: string[] = [];
  const custStmts = CUSTOMERS.map((c, i) => {
    const id = `cust-${String(i + 1).padStart(3, '0')}`;
    customerIds.push(id);
    return db.prepare('INSERT INTO customers (id, user_id, company_name, contact_person, email, phone, notes) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .bind(id, DEMO_USER.id, c.company, c.contact, c.email, c.phone, `Location: ${c.location}`);
  });
  await db.batch(custStmts);

  // Create projects
  const projectIds: string[] = [];
  const projStmts = PROJECTS.map((p, i) => {
    const id = `proj-${String(i + 1).padStart(3, '0')}`;
    projectIds.push(id);
    return db.prepare('INSERT INTO projects (id, user_id, customer_id, name, description, status) VALUES (?, ?, ?, ?, ?, ?)')
      .bind(id, DEMO_USER.id, customerIds[p.customer], p.name, p.desc, 'active');
  });
  await db.batch(projStmts);

  // Generate and insert RFQs
  const rfqs = generateRfqs(rand);
  const rfqIds: string[] = [];

  // Batch in groups of 25 (D1 batch limit)
  for (let batch = 0; batch < 6; batch++) {
    const stmts = [];
    for (let i = batch * 25; i < Math.min((batch + 1) * 25, 150); i++) {
      const r = rfqs[i];
      const id = `rfq-${String(i + 1).padStart(4, '0')}`;
      rfqIds.push(id);
      stmts.push(db.prepare(`INSERT INTO rfqs (id, user_id, project_id, customer_id, rfq_number, customer_rfq_number, rfq_type, rfq_source, part_name, product_category, product_number, material, thickness, quantity, quantity_unit, due_date, priority, status, estimated_value, currency_code, target_price, win_probability, business_priority, follow_up_date, rfq_received_date, quote_submission_due_date, customer_decision_date, sop_date, expected_award_date, customer_location, drawing_2d_available, drawing_3d_available, step_file_available, dxf_file_available, is_draft, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`)
        .bind(
          id, DEMO_USER.id,
          r.project_idx !== null ? projectIds[r.project_idx] : null,
          customerIds[r.customer_idx],
          r.rfq_number, r.customer_rfq_number, r.rfq_type, r.rfq_source,
          r.part_name, r.product_category, r.product_number,
          r.material, r.thickness, r.quantity, r.quantity_unit,
          r.due_date, r.priority, r.status,
          r.estimated_value, r.currency_code, r.target_price, r.win_probability,
          r.business_priority, r.follow_up_date,
          r.rfq_received_date, r.quote_submission_due_date, r.customer_decision_date,
          r.sop_date, r.expected_award_date, r.customer_location,
          r.drawing_2d_available, r.drawing_3d_available, r.step_file_available, r.dxf_file_available,
          r.created_at, r.created_at
        ));
    }
    await db.batch(stmts);
  }

  // Program volumes for assembly/project RFQs
  const volStmts: any[] = [];
  rfqs.forEach((r, i) => {
    if (r.rfq_type !== 'single_part' && rand() > 0.3) {
      const baseVol = r.quantity;
      [2026, 2027, 2028].forEach((year, yi) => {
        volStmts.push(db.prepare('INSERT INTO rfq_program_volumes (id, rfq_id, year, volume) VALUES (?, ?, ?, ?)')
          .bind(`vol-${String(i + 1).padStart(4, '0')}-${year}`, rfqIds[i], year, Math.round(baseVol * (1 + yi * 0.5))));
      });
    }
  });
  if (volStmts.length > 0) {
    for (let b = 0; b < Math.ceil(volStmts.length / 25); b++) {
      await db.batch(volStmts.slice(b * 25, (b + 1) * 25));
    }
  }

  // Attachments
  const attachments = generateAttachments(rfqs, rand);
  const attStmts = attachments.map((a, i) => {
    return db.prepare('INSERT INTO rfq_attachments (id, rfq_id, user_id, file_name, file_size, file_type, storage_key, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(`att-${String(i + 1).padStart(4, '0')}`, rfqIds[a.rfq_idx], DEMO_USER.id, a.file_name, a.file_size, a.file_type, `demo/${a.file_name}`, a.created_at);
  });
  for (let b = 0; b < Math.ceil(attStmts.length / 25); b++) {
    await db.batch(attStmts.slice(b * 25, (b + 1) * 25));
  }

  // Activity log
  const activities = generateActivities(rfqs, rand);
  const actStmts = activities.map((a, i) => {
    const rfqIdx = Math.floor(rand() * 150);
    return db.prepare('INSERT INTO activity (id, user_id, type, entity_type, entity_id, description, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .bind(`act-${String(i + 1).padStart(4, '0')}`, DEMO_USER.id, a.type, a.entity_type, rfqIds[rfqIdx], a.description, a.created_at);
  });
  for (let b = 0; b < Math.ceil(actStmts.length / 25); b++) {
    await db.batch(actStmts.slice(b * 25, (b + 1) * 25));
  }

  // Notifications
  const notifStmts = [
    { type: 'rfq_due', title: 'RFQ Due Tomorrow', message: 'RFQ-2026-1085 for Tata Auto Components is due tomorrow', link: '/workspace/rfqs/rfq-0085' },
    { type: 'rfq_overdue', title: 'RFQ Overdue', message: 'RFQ-2026-1023 for JCB India is overdue by 2 days', link: '/workspace/rfqs/rfq-0023' },
    { type: 'rfq_won', title: 'RFQ Won!', message: 'RFQ-2026-1038 marked as Won — Bharat Forge — ₹4.2L', link: '/workspace/rfqs/rfq-0038' },
    { type: 'follow_up', title: 'Follow-up Reminder', message: 'Follow up on RFQ-2026-1061 for Atlas Copco', link: '/workspace/rfqs/rfq-0061' },
    { type: 'rfq_due', title: 'RFQ Due This Week', message: 'RFQ-2026-1092 for Schneider Electric is due in 3 days', link: '/workspace/rfqs/rfq-0092' },
  ].map((n, i) => db.prepare('INSERT INTO notifications (id, user_id, rfq_id, type, title, message, link, is_read, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(`notif-${String(i + 1).padStart(3, '0')}`, DEMO_USER.id, rfqIds[Math.min(i * 20, 149)], n.type, n.title, n.message, n.link, 0, datetimeAgo(i, i * 3)));
  await db.batch(notifStmts);

  // Saved calculations
  const calcStmts = Array.from({ length: 20 }, (_, i) => {
    const types = ['steel-weight', 'material-cost', 'bend-allowance', 'press-tonnage', 'blanks-per-sheet'];
    const calcType = types[i % types.length];
    const part = PARTS[i % PARTS.length];
    return db.prepare('INSERT INTO saved_calculations (id, user_id, project_id, calculator_type, inputs, results, name, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(`calc-${String(i + 1).padStart(3, '0')}`, DEMO_USER.id, projectIds[i % projectIds.length], calcType,
        JSON.stringify({ material: part.material, thickness: part.thickness, length: 500, width: 300 }),
        JSON.stringify({ weight: (part.thickness * 500 * 300 * 0.00000785).toFixed(2), cost: Math.round(part.thickness * 85 * (500 * 300 / 1000000)) }),
        `${part.name} — ${calcType.replace('-', ' ')}`, datetimeAgo(Math.floor(rand() * 60), Math.floor(rand() * 12)));
  });
  await db.batch(calcStmts);

  return { success: true, message: `Demo seeded: 1 user, ${CUSTOMERS.length} customers, ${PROJECTS.length} projects, 150 RFQs, ${activities.length} activities, ${attachments.length} attachments` };
}
