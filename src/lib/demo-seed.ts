/**
 * Repeatable Demo Workspace Generator for MfgCal RFQ Tracker.
 * Deterministic: seededRandom(42) ensures identical output every run.
 * Multi-year: 2024, 2025, 2026 data for analytics, year-comparison, growth analysis.
 */

import { hashPassword } from './auth';

// ─── Deterministic RNG ───────────────────────────────────────────────────────
function seededRandom(seed: number) {
  let s = seed;
  return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
}

function pick<T>(arr: T[], rand: () => number): T { return arr[Math.floor(rand() * arr.length)]; }
function pickWeighted<T>(arr: T[], weights: number[], rand: () => number): T {
  const total = weights.reduce((a, b) => a + b, 0);
  let r = rand() * total;
  for (let i = 0; i < arr.length; i++) { r -= weights[i]; if (r <= 0) return arr[i]; }
  return arr[arr.length - 1];
}

// ─── Static Data ─────────────────────────────────────────────────────────────
const DEMO_USER = {
  id: 'demo-user-precision-mfg',
  email: 'rajesh.patil@precisionmfg.in',
  name: 'Rajesh Patil',
  company: 'Precision Manufacturing Solutions Pvt Ltd',
};

const CUSTOMERS = [
  { company: 'Tata Auto Components', contact: 'Suresh Deshmukh', email: 'suresh.deshmukh@tataauto.com', phone: '+91 98765 43210', location: 'Pune', growth: 'growing' },
  { company: 'Bajaj Engineering', contact: 'Priya Sharma', email: 'priya.sharma@bajaj.com', phone: '+91 98234 56789', location: 'Pune', growth: 'growing' },
  { company: 'Bharat Forge', contact: 'Vikram Kulkarni', email: 'vikram.kulkarni@bharatforge.com', phone: '+91 99876 54321', location: 'Pune', growth: 'stable' },
  { company: 'Mahindra Systems', contact: 'Anand Joshi', email: 'anand.joshi@mahindra.com', phone: '+91 98123 45678', location: 'Nashik', growth: 'growing' },
  { company: 'Kirloskar Industries', contact: 'Rahul Mehta', email: 'rahul.mehta@kirloskar.com', phone: '+91 97654 32109', location: 'Pune', growth: 'stable' },
  { company: 'Cummins India', contact: 'Sneha Naik', email: 'sneha.naik@cummins.com', phone: '+91 96543 21098', location: 'Phaltan', growth: 'stable' },
  { company: 'Precision Sheet Metals', contact: 'Manoj Kumar', email: 'manoj.kumar@psm.co.in', phone: '+91 95432 10987', location: 'Pune', growth: 'declining' },
  { company: 'Industrial Fabrication Solutions', contact: 'Amit Deshpande', email: 'amit.d@indufab.com', phone: '+91 94321 09876', location: 'Aurangabad', growth: 'stable' },
  { company: 'Automotive Stamping Works', contact: 'Kavita Rane', email: 'kavita.rane@aswstamping.com', phone: '+91 93210 98765', location: 'Pune', growth: 'growing' },
  { company: 'Sheet Metal Technologies', contact: 'Nitin Patil', email: 'nitin.patil@smtech.in', phone: '+91 92109 87654', location: 'Nashik', growth: 'declining' },
  { company: 'JCB India', contact: 'Deepak Sawant', email: 'deepak.sawant@jcb.com', phone: '+91 91098 76543', location: 'Pune', growth: 'growing' },
  { company: 'Atlas Copco', contact: 'Sanjay Bhosale', email: 'sanjay.bhosale@atlascopco.com', phone: '+91 90987 65432', location: 'Pune', growth: 'stable' },
  { company: 'Thermax', contact: 'Pooja Jadhav', email: 'pooja.jadhav@thermax.com', phone: '+91 89876 54321', location: 'Pune', growth: 'stable' },
];

const PROJECTS = [
  { name: 'Chassis Bracket Assembly', customerIdx: 0, desc: 'EV chassis mounting brackets and sub-assemblies' },
  { name: 'Engine Mount Bracket', customerIdx: 1, desc: 'Heavy-duty engine mounting components' },
  { name: 'Battery Tray', customerIdx: 3, desc: 'Electric vehicle battery enclosure trays' },
  { name: 'Electrical Cabinet', customerIdx: 5, desc: 'Power generation electrical housings' },
  { name: 'Sheet Metal Enclosure', customerIdx: 7, desc: 'Industrial instrument enclosures' },
  { name: 'Structural Frame', customerIdx: 10, desc: 'Construction equipment structural frames' },
  { name: 'Silencer Assembly', customerIdx: 2, desc: 'Exhaust system silencer assemblies' },
  { name: 'Control Panel Housing', customerIdx: 4, desc: 'Industrial control panel housings' },
  { name: 'Hydraulic Cover Plate', customerIdx: 11, desc: 'Compressor hydraulic system covers' },
  { name: 'Heat Exchanger Plates', customerIdx: 12, desc: 'Heat exchanger plate and frame components' },
];

const PARTS = [
  { name: 'Motor Mount Bracket', material: 'MS', thickness: 3.0 },
  { name: 'Control Panel Enclosure', material: 'CRCA', thickness: 1.2 },
  { name: 'Battery Tray Assembly', material: 'MS', thickness: 2.0 },
  { name: 'Hydraulic Cover Plate', material: 'SS304', thickness: 4.0 },
  { name: 'Support Frame', material: 'MS', thickness: 6.0 },
  { name: 'Sensor Mount', material: 'Aluminium 6061', thickness: 1.5 },
  { name: 'Machine Guard', material: 'MS', thickness: 1.5 },
  { name: 'Electrical Cabinet Door', material: 'CRCA', thickness: 1.2 },
  { name: 'Pump Housing', material: 'SS316', thickness: 8.0 },
  { name: 'Cooling Fan Bracket', material: 'GI', thickness: 1.0 },
  { name: 'Base Plate Assembly', material: 'MS', thickness: 12.0 },
  { name: 'Welded Chassis Bracket', material: 'MS', thickness: 4.0 },
  { name: 'Terminal Box Cover', material: 'CRCA', thickness: 0.8 },
  { name: 'Heat Sink Plate', material: 'Aluminium 6061', thickness: 4.0 },
  { name: 'Exhaust Shield Plate', material: 'SS304', thickness: 2.0 },
  { name: 'Compressor Mount Frame', material: 'MS', thickness: 6.0 },
  { name: 'Relay Panel Enclosure', material: 'CRCA', thickness: 1.5 },
  { name: 'Filter Housing', material: 'SS304', thickness: 4.0 },
  { name: 'PLC Cabinet', material: 'CRCA', thickness: 1.2 },
  { name: 'Bearing Housing Cap', material: 'SS304', thickness: 8.0 },
  { name: 'Flange Adapter Plate', material: 'SS316', thickness: 6.0 },
  { name: 'Servo Motor Bracket', material: 'Aluminium 6061', thickness: 4.0 },
  { name: 'Junction Box Enclosure', material: 'CRCA', thickness: 1.0 },
  { name: 'Impeller Cover Plate', material: 'SS316', thickness: 4.0 },
  { name: 'Transformer Mount', material: 'MS', thickness: 4.0 },
];

const RFQ_SOURCES = ['Email', 'Customer Portal', 'Existing Customer', 'Sales Team', 'Website Inquiry', 'Referral'];
const PRIORITIES = ['low', 'medium', 'medium', 'high', 'critical'];
const BIZ_PRIORITIES = ['low', 'normal', 'normal', 'normal', 'strategic', 'key_account'];
const RFQ_TYPES: string[] = ['single_part', 'single_part', 'single_part', 'assembly', 'project_rfq'];
const LOST_REASONS = ['Price Too High', 'Lead Time', 'Competitor Won', 'Technical Rejection', 'Customer Cancelled', 'Other'];
const QUANTITIES = [50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000];

// ─── Monthly RFQ Targets (realistic manufacturing growth trend) ──────────────
// These ensure multi-year analytics charts have meaningful data
const MONTHLY_TARGETS: Record<number, number[]> = {
  2024: [6, 9, 5, 5, 8, 3, 7, 6, 8, 5, 4, 7],   // Total: ~73
  2025: [4, 6, 5, 8, 7, 10, 6, 8, 5, 7, 9, 6],   // Total: ~81
  2026: [7, 9, 11, 8, 13, 15, 0, 0, 0, 0, 0, 0],  // Through Jun only: ~63
};

// ─── Helper Functions ────────────────────────────────────────────────────────
function formatDate(d: Date): string { return d.toISOString().slice(0, 10); }
function formatDatetime(d: Date): string { return d.toISOString().replace('T', ' ').slice(0, 19); }

function randomDateInMonth(year: number, month: number, rand: () => number): Date {
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const day = Math.floor(rand() * daysInMonth) + 1;
  const hour = Math.floor(rand() * 12) + 8; // 8am-8pm
  const min = Math.floor(rand() * 60);
  return new Date(year, month, day, hour, min, 0);
}

function addDaysToDate(d: Date, days: number): Date {
  const r = new Date(d); r.setDate(r.getDate() + days); return r;
}

// ─── RFQ Generation ──────────────────────────────────────────────────────────
interface GeneratedRfq {
  rfq_number: string; customer_idx: number; project_idx: number | null;
  rfq_type: string; rfq_source: string; customer_rfq_number: string;
  customer_location: string; part_name: string; product_category: string;
  product_number: string; material: string; thickness: number;
  quantity: number; quantity_unit: string; due_date: string;
  priority: string; status: string; estimated_value: number;
  currency_code: string; target_price: number; win_probability: number;
  business_priority: string;
  rfq_received_date: string; quote_submission_due_date: string;
  customer_decision_date: string; sop_date: string; expected_award_date: string;
  drawing_2d_available: number; drawing_3d_available: number;
  step_file_available: number; dxf_file_available: number;
  created_at: string; lost_reason: string | null;
  won_at: string | null; updated_at: string;
}

function generateAllRfqs(rand: () => number): GeneratedRfq[] {
  const rfqs: GeneratedRfq[] = [];
  let rfqCounter = 1001;
  const now = new Date(2026, 5, 26); // June 26, 2026

  for (const [yearStr, targets] of Object.entries(MONTHLY_TARGETS)) {
    const year = parseInt(yearStr);
    for (let month = 0; month < 12; month++) {
      const count = targets[month];
      if (count === 0) continue;

      for (let i = 0; i < count; i++) {
        const createdDate = randomDateInMonth(year, month, rand);
        // Don't generate future RFQs
        if (createdDate > now) continue;

        const custIdx = Math.floor(rand() * CUSTOMERS.length);
        const part = pick(PARTS, rand);
        const partIdx = PARTS.indexOf(part);

        // Status assignment: older RFQs more likely to be closed
        const ageInDays = Math.floor((now.getTime() - createdDate.getTime()) / 86400000);
        let status: string;
        if (ageInDays > 180) {
          // Old: mostly closed
          status = pickWeighted(['won', 'lost', 'quote_sent'], [45, 30, 25], rand);
        } else if (ageInDays > 60) {
          // Mid-age: mixed
          status = pickWeighted(['won', 'lost', 'quote_sent', 'quote_ready', 'costing'], [30, 20, 20, 15, 15], rand);
        } else if (ageInDays > 20) {
          // Recent
          status = pickWeighted(['reviewing', 'costing', 'quote_ready', 'quote_sent', 'won', 'lost'], [15, 25, 20, 20, 10, 10], rand);
        } else {
          // Very recent (already handed to Product Development on save — never 'new')
          status = pickWeighted(['reviewing', 'parallel_review', 'costing'], [40, 35, 25], rand);
        }

        const qty = pick(QUANTITIES, rand);
        const basePrice = part.thickness * (part.material.includes('SS') ? 120 : part.material.includes('Aluminium') ? 85 : 35) + (rand() * 200 + 50);
        const value = Math.round(qty * basePrice);
        const targetPrice = Math.round(basePrice * (0.85 + rand() * 0.1));
        const winProb = status === 'won' ? 100 : status === 'lost' ? 0 : Math.round(20 + rand() * 70);

        const dueDaysAfterCreate = Math.floor(rand() * 30) + 7;
        const dueDate = addDaysToDate(createdDate, dueDaysAfterCreate);

        // Assign project: All RFQs must belong to a project (Project-First architecture)
        const projectIdx = custIdx < PROJECTS.length ? custIdx : custIdx % PROJECTS.length;
        const customerRfqNum = `${CUSTOMERS[custIdx].company.split(' ')[0].toUpperCase().slice(0, 4)}-${year}-${Math.floor(rand() * 9000 + 1000)}`;

        const has2d = rand() > 0.2 ? 1 : 0;
        const has3d = rand() > 0.5 ? 1 : 0;

        const lostReason = status === 'lost' ? pick(LOST_REASONS, rand) : null;
        const wonAt = status === 'won' ? formatDatetime(addDaysToDate(createdDate, Math.floor(rand() * 30) + 15)) : null;
        const updatedAt = status === 'won' ? wonAt! : status === 'lost' ? formatDatetime(addDaysToDate(createdDate, Math.floor(rand() * 30) + 10)) : formatDatetime(createdDate);

        rfqs.push({
          rfq_number: `RFQ-${year}-${rfqCounter++}`,
          customer_idx: custIdx,
          project_idx: projectIdx,
          rfq_type: pick(RFQ_TYPES, rand),
          rfq_source: pick(RFQ_SOURCES, rand),
          customer_rfq_number: customerRfqNum,
          customer_location: CUSTOMERS[custIdx].location,
          part_name: part.name,
          product_category: part.material.includes('SS') ? 'Stainless Components' : part.material.includes('Aluminium') ? 'Aluminium Parts' : 'MS Fabrication',
          product_number: `PN-${String(partIdx + 1).padStart(4, '0')}-${String.fromCharCode(65 + Math.floor(rand() * 3))}`,
          material: part.material,
          thickness: part.thickness,
          quantity: qty,
          quantity_unit: 'pieces',
          due_date: formatDate(dueDate),
          priority: pick(PRIORITIES, rand),
          status,
          estimated_value: value,
          currency_code: 'INR',
          target_price: targetPrice,
          win_probability: winProb,
          business_priority: pick(BIZ_PRIORITIES, rand),
          rfq_received_date: formatDate(createdDate),
          quote_submission_due_date: formatDate(dueDate),
          customer_decision_date: formatDate(addDaysToDate(dueDate, 14)),
          sop_date: formatDate(addDaysToDate(dueDate, 90)),
          expected_award_date: formatDate(addDaysToDate(dueDate, 7)),
          drawing_2d_available: has2d,
          drawing_3d_available: has3d,
          step_file_available: has3d && rand() > 0.3 ? 1 : 0,
          dxf_file_available: rand() > 0.4 ? 1 : 0,
          created_at: formatDatetime(createdDate),
          lost_reason: lostReason,
          won_at: wonAt,
          updated_at: updatedAt,
        });
      }
    }
  }

  // Sort by created_at ascending
  rfqs.sort((a, b) => a.created_at.localeCompare(b.created_at));

  // Now adjust customer activity for health status distribution:
  // Customers 0-8 (9): Active (last RFQ ≤30 days) → ~70%
  // Customers 9-10 (2): Cooling (31-90 days) → ~15%
  // Customers 11-12 (2): Dormant (>90 days) → ~15%
  // Ensure each group has an RFQ in the right window

  // Active customers: ensure at least one RFQ in last 20 days
  const activeCustomers = [0, 1, 2, 3, 4, 5, 6, 7, 8];
  for (const ci of activeCustomers) {
    const d = new Date(2026, 5, Math.floor(rand() * 10) + 15, 10, 30); // June 15-25
    const part = pick(PARTS, rand);
    const qty = pick(QUANTITIES, rand);
    const basePrice = part.thickness * 50 + rand() * 200;
    rfqs.push({
      rfq_number: `RFQ-2026-${rfqCounter++}`,
      customer_idx: ci,
      project_idx: ci < PROJECTS.length ? ci : ci % PROJECTS.length,
      rfq_type: 'single_part', rfq_source: 'Email',
      customer_rfq_number: `${CUSTOMERS[ci].company.split(' ')[0].toUpperCase().slice(0, 4)}-2026-${Math.floor(rand() * 9000 + 1000)}`,
      customer_location: CUSTOMERS[ci].location,
      part_name: part.name, product_category: 'MS Fabrication',
      product_number: `PN-RECENT-${ci}`, material: part.material, thickness: part.thickness,
      quantity: qty, quantity_unit: 'pieces',
      due_date: formatDate(addDaysToDate(d, 14)),
      priority: 'medium', status: pickWeighted(['reviewing', 'parallel_review', 'costing'], [40, 35, 25], rand),
      estimated_value: Math.round(qty * basePrice),
      currency_code: 'INR', target_price: Math.round(basePrice * 0.9),
      win_probability: Math.round(30 + rand() * 50),
      business_priority: 'normal',
      rfq_received_date: formatDate(d), quote_submission_due_date: formatDate(addDaysToDate(d, 14)),
      customer_decision_date: formatDate(addDaysToDate(d, 28)),
      sop_date: formatDate(addDaysToDate(d, 120)), expected_award_date: formatDate(addDaysToDate(d, 21)),
      drawing_2d_available: 1, drawing_3d_available: 0, step_file_available: 0, dxf_file_available: 1,
      created_at: formatDatetime(d), lost_reason: null, won_at: null, updated_at: formatDatetime(d),
    });
  }

  // Re-sort
  rfqs.sort((a, b) => a.created_at.localeCompare(b.created_at));
  return rfqs;
}

// ─── Activity Generation ─────────────────────────────────────────────────────
function generateActivities(rfqs: GeneratedRfq[], rand: () => number) {
  const activities: { type: string; entity_type: string; entity_id_idx: number; description: string; created_at: string }[] = [];

  rfqs.forEach((r, i) => {
    // Created activity for every RFQ
    activities.push({ type: 'created', entity_type: 'rfq', entity_id_idx: i, description: `RFQ ${r.rfq_number} created for ${CUSTOMERS[r.customer_idx].company}`, created_at: r.created_at });

    // Stage progression activities based on final status
    const stages = ['new', 'reviewing', 'costing', 'quote_ready', 'quote_sent', 'won', 'lost'];
    const finalIdx = stages.indexOf(r.status);
    const createdD = new Date(r.created_at.replace(' ', 'T'));
    for (let s = 1; s <= Math.min(finalIdx, 4); s++) {
      const progressDate = addDaysToDate(createdD, s * (Math.floor(rand() * 5) + 2));
      activities.push({ type: 'status_changed', entity_type: 'rfq', entity_id_idx: i, description: `${r.rfq_number} moved to ${stages[s]}`, created_at: formatDatetime(progressDate) });
    }

    if (r.status === 'won') {
      const wonDate = addDaysToDate(createdD, Math.floor(rand() * 30) + 15);
      activities.push({ type: 'won', entity_type: 'rfq', entity_id_idx: i, description: `RFQ ${r.rfq_number} Won — ${CUSTOMERS[r.customer_idx].company} — ₹${(r.estimated_value / 100000).toFixed(1)}L`, created_at: formatDatetime(wonDate) });
    } else if (r.status === 'lost') {
      const lostDate = addDaysToDate(createdD, Math.floor(rand() * 30) + 10);
      activities.push({ type: 'lost', entity_type: 'rfq', entity_id_idx: i, description: `RFQ ${r.rfq_number} Lost — ${r.lost_reason}`, created_at: formatDatetime(lostDate) });
    } else if (r.status === 'quote_sent') {
      const sentDate = addDaysToDate(createdD, Math.floor(rand() * 20) + 10);
      activities.push({ type: 'quote_sent', entity_type: 'rfq', entity_id_idx: i, description: `Quote submitted for ${r.rfq_number} — ₹${(r.estimated_value / 100000).toFixed(1)}L`, created_at: formatDatetime(sentDate) });
    }
  });

  activities.sort((a, b) => b.created_at.localeCompare(a.created_at));
  return activities.slice(0, 500);
}

// ─── Main Seed Function ──────────────────────────────────────────────────────
export async function seedDemoData(db: D1Database): Promise<{ success: boolean; message: string; report?: Record<string, any> }> {
  const rand = seededRandom(42);

  // Wipe existing demo data
  const existing = await db.prepare('SELECT id FROM users WHERE id = ?').bind(DEMO_USER.id).first();
  if (existing) {
    await db.batch([
      db.prepare('DELETE FROM rfq_status_log WHERE user_id = ?').bind(DEMO_USER.id),
      db.prepare('DELETE FROM activity WHERE user_id = ?').bind(DEMO_USER.id),
      db.prepare('DELETE FROM rfq_attachments WHERE user_id = ?').bind(DEMO_USER.id),
      db.prepare('DELETE FROM rfq_child_parts WHERE rfq_id IN (SELECT id FROM rfqs WHERE user_id = ?)').bind(DEMO_USER.id),
      db.prepare('DELETE FROM rfq_program_volumes WHERE rfq_id IN (SELECT id FROM rfqs WHERE user_id = ?)').bind(DEMO_USER.id),
      db.prepare('DELETE FROM reminders WHERE user_id = ?').bind(DEMO_USER.id),
      db.prepare('DELETE FROM notifications WHERE user_id = ?').bind(DEMO_USER.id),
      db.prepare('DELETE FROM notes WHERE user_id = ?').bind(DEMO_USER.id),
      db.prepare('DELETE FROM saved_calculations WHERE user_id = ?').bind(DEMO_USER.id),
      db.prepare('DELETE FROM rfqs WHERE user_id = ?').bind(DEMO_USER.id),
      db.prepare('DELETE FROM projects WHERE created_by = ?').bind(DEMO_USER.id),
      db.prepare('DELETE FROM customers WHERE user_id = ?').bind(DEMO_USER.id),
      db.prepare('DELETE FROM sessions WHERE user_id = ?').bind(DEMO_USER.id),
      db.prepare('DELETE FROM user_settings WHERE user_id = ?').bind(DEMO_USER.id),
      db.prepare('DELETE FROM users WHERE id = ?').bind(DEMO_USER.id),
    ]);
  }

  // Create user (password: "demo1234") - use the same hashing as auth.ts
  const passwordHash = await hashPassword('demo1234');

  await db.prepare('INSERT INTO users (id, email, password_hash, name, company, created_at) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(DEMO_USER.id, DEMO_USER.email, passwordHash, DEMO_USER.name, DEMO_USER.company, '2024-01-05 09:00:00').run();
  await db.prepare('INSERT INTO user_settings (user_id, default_currency) VALUES (?, ?)').bind(DEMO_USER.id, 'INR').run();

  // Create customers
  const customerIds: string[] = [];
  const custStmts = CUSTOMERS.map((c, i) => {
    const id = `cust-${String(i + 1).padStart(3, '0')}`;
    customerIds.push(id);
    return db.prepare('INSERT INTO customers (id, user_id, company_name, contact_person, email, phone, notes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(id, DEMO_USER.id, c.company, c.contact, c.email, c.phone, `Location: ${c.location}`, '2024-01-10 10:00:00');
  });
  await db.batch(custStmts);

  // Create projects (uses new schema from migration 087)
  // Get demo user's company_id (or use 'demo-company' as fallback)
  const demoUserRecord = await db.prepare('SELECT company_id FROM users WHERE id = ?').bind(DEMO_USER.id).first<{ company_id: string | null }>();
  const companyId = demoUserRecord?.company_id || 'demo-company';

  const projectIds: string[] = [];
  const projStmts = PROJECTS.map((p, i) => {
    const id = `proj-${String(i + 1).padStart(3, '0')}`;
    projectIds.push(id);
    const projectNumber = `PRJ-2024-${String(i + 1).padStart(5, '0')}`;
    return db.prepare('INSERT INTO projects (id, company_id, project_number, project_name, description, customer_id, calendar_id, status, created_by, updated_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, (SELECT id FROM calendar_master WHERE company_id = ? AND is_default = 1 LIMIT 1), ?, ?, ?, ?, ?)')
      .bind(id, companyId, projectNumber, p.name, p.desc, customerIds[p.customerIdx], companyId, 'planning', DEMO_USER.id, DEMO_USER.id, '2024-01-15 10:00:00', '2024-01-15 10:00:00');
  });
  await db.batch(projStmts);

  // Generate RFQs
  const rfqs = generateAllRfqs(rand);
  const rfqIds: string[] = [];

  // Insert in batches of 20 (safe for D1)
  for (let batch = 0; batch < Math.ceil(rfqs.length / 20); batch++) {
    const stmts = [];
    for (let i = batch * 20; i < Math.min((batch + 1) * 20, rfqs.length); i++) {
      const r = rfqs[i];
      const id = `rfq-${String(i + 1).padStart(4, '0')}`;
      rfqIds.push(id);
      stmts.push(db.prepare(`INSERT INTO rfqs (id, user_id, project_id, customer_id, rfq_number, customer_rfq_number, rfq_type, rfq_source, part_name, product_category, product_number, material, thickness, quantity, quantity_unit, due_date, priority, status, estimated_value, currency_code, target_price, win_probability, business_priority, rfq_received_date, quote_submission_due_date, customer_decision_date, sop_date, expected_award_date, customer_location, drawing_2d_available, drawing_3d_available, step_file_available, dxf_file_available, is_draft, notes, created_at, updated_at, won_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?)`)
        .bind(
          id, DEMO_USER.id,
          r.project_idx !== null ? projectIds[r.project_idx] : null,
          customerIds[r.customer_idx],
          r.rfq_number, r.customer_rfq_number, r.rfq_type, r.rfq_source,
          r.part_name, r.product_category, r.product_number,
          r.material, r.thickness, r.quantity, r.quantity_unit,
          r.due_date, r.priority, r.status,
          r.estimated_value, r.currency_code, r.target_price, r.win_probability,
          r.business_priority,
          r.rfq_received_date, r.quote_submission_due_date, r.customer_decision_date,
          r.sop_date, r.expected_award_date, r.customer_location,
          r.drawing_2d_available, r.drawing_3d_available, r.step_file_available, r.dxf_file_available,
          r.lost_reason,
          r.created_at, r.updated_at, r.won_at
        ));
    }
    await db.batch(stmts);
  }

  // Program volumes for assembly RFQs
  const volStmts: any[] = [];
  rfqs.forEach((r, i) => {
    if (r.rfq_type !== 'single_part' && rand() > 0.4) {
      const baseVol = r.quantity;
      [2025, 2026, 2027].forEach((year, yi) => {
        volStmts.push(db.prepare('INSERT INTO rfq_program_volumes (id, rfq_id, year, volume) VALUES (?, ?, ?, ?)')
          .bind(`vol-${String(i + 1).padStart(4, '0')}-${year}`, rfqIds[i], year, Math.round(baseVol * (1 + yi * 0.3))));
      });
    }
  });
  for (let b = 0; b < Math.ceil(volStmts.length / 20); b++) {
    await db.batch(volStmts.slice(b * 20, (b + 1) * 20));
  }

  // Activity log
  const activities = generateActivities(rfqs, rand);
  for (let b = 0; b < Math.ceil(activities.length / 20); b++) {
    const stmts = activities.slice(b * 20, (b + 1) * 20).map((a, i) => {
      const idx = b * 20 + i;
      return db.prepare('INSERT INTO activity (id, user_id, type, entity_type, entity_id, description, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
        .bind(`act-${String(idx + 1).padStart(4, '0')}`, DEMO_USER.id, a.type, a.entity_type, rfqIds[a.entity_id_idx], a.description, a.created_at);
    });
    await db.batch(stmts);
  }

  // Notifications
  const notifStmts = [
    { type: 'rfq_due', title: 'RFQ Due Tomorrow', message: `${rfqs[rfqs.length - 1]?.rfq_number || 'RFQ'} is due tomorrow`, link: `/workspace/rfqs/${rfqIds[rfqIds.length - 1]}/` },
    { type: 'rfq_overdue', title: 'RFQ Overdue', message: `${rfqs[rfqs.length - 5]?.rfq_number || 'RFQ'} is overdue by 2 days`, link: `/workspace/rfqs/${rfqIds[rfqIds.length - 5]}/` },
    { type: 'rfq_won', title: 'RFQ Won!', message: 'Tata Auto Components order confirmed — ₹4.2L', link: `/workspace/rfqs/${rfqIds[0]}/` },
    { type: 'rfq_due', title: 'RFQ Due This Week', message: `${rfqs[rfqs.length - 8]?.rfq_number || 'RFQ'} due in 3 days`, link: `/workspace/rfqs/${rfqIds[rfqIds.length - 8]}/` },
  ].map((n, i) => db.prepare('INSERT INTO notifications (id, company_id, user_id, rfq_id, type, title, message, link, is_read, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(`notif-${String(i + 1).padStart(3, '0')}`, DEMO_USER.company_id, DEMO_USER.id, rfqIds[Math.max(0, rfqIds.length - (i + 1) * 5)], n.type, n.title, n.message, n.link, 0, `2026-06-${String(13 - i).padStart(2, '0')} 10:00:00`));
  await db.batch(notifStmts);

  // Saved calculations
  const calcStmts = Array.from({ length: 15 }, (_, i) => {
    const types = ['steel-weight', 'material-cost', 'bend-allowance', 'press-tonnage', 'blanks-per-sheet'];
    const calcType = types[i % types.length];
    const part = PARTS[i % PARTS.length];
    return db.prepare('INSERT INTO saved_calculations (id, user_id, project_id, calculator_type, inputs, results, name, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(`calc-${String(i + 1).padStart(3, '0')}`, DEMO_USER.id, projectIds[i % projectIds.length], calcType,
        JSON.stringify({ material: part.material, thickness: part.thickness, length: 500, width: 300 }),
        JSON.stringify({ weight: (part.thickness * 500 * 300 * 0.00000785).toFixed(2), cost: Math.round(part.thickness * 85 * (500 * 300 / 1000000)) }),
        `${part.name} — ${calcType.replace(/-/g, ' ')}`,
        `2026-${String((i % 6) + 1).padStart(2, '0')}-${String(Math.floor(rand() * 28) + 1).padStart(2, '0')} 14:00:00`);
  });
  await db.batch(calcStmts);

  // RFQ Status Log entries for won/lost RFQs
  const statusLogStmts: any[] = [];
  rfqs.forEach((r, i) => {
    if (r.status === 'won' || r.status === 'lost') {
      statusLogStmts.push(db.prepare('INSERT INTO rfq_status_log (id, rfq_id, user_id, old_status, new_status, reason, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
        .bind(`slog-${String(i + 1).padStart(4, '0')}`, rfqIds[i], DEMO_USER.id, 'quote_sent', r.status,
          r.status === 'lost' ? (r.lost_reason || 'Customer decision') : 'Customer confirmed order',
          r.created_at));
    }
  });
  for (let b = 0; b < Math.ceil(statusLogStmts.length / 20); b++) {
    await db.batch(statusLogStmts.slice(b * 20, (b + 1) * 20));
  }

  // ─── Workflow Instances & Department Tasks for active RFQs ────────────────
  // Required for RFQ Communication system (reminders/escalations) to resolve recipients.
  // Only create for non-terminal RFQs that would have active workflow states.

  // Get the default workflow template for this company
  const defaultTemplate = await db.prepare(
    `SELECT id FROM workflow_templates WHERE company_id = ? AND is_default = 1 AND is_active = 1 LIMIT 1`
  ).bind(companyId).first<{ id: string }>();

  if (defaultTemplate) {
    // Get template steps ordered by sequence
    const templateSteps = await db.prepare(
      `SELECT id, department_id, department_name, sequence, is_parallel, parallel_group
       FROM workflow_template_steps WHERE template_id = ? ORDER BY sequence ASC`
    ).bind(defaultTemplate.id).all<{
      id: string; department_id: string; department_name: string;
      sequence: number; is_parallel: number; parallel_group: number | null;
    }>();

    const steps = templateSteps.results || [];

    if (steps.length > 0) {
      // Map RFQ statuses to approximate step sequences
      const STATUS_TO_SEQUENCE: Record<string, number> = {
        'new': 1,
        'reviewing': 2,
        'parallel_review': 3, // parallel group
        'consolidation': 4,
        'costing': 5,
        'management_review': 6,
        'quote_ready': 7,
        'quote_sent': 8,
      };

      // Get all department users for task assignment
      const deptUsers = await db.prepare(
        `SELECT u.id, u.department_id FROM users u
         WHERE u.company_id = ? AND u.status = 'active' AND u.department_id IS NOT NULL`
      ).bind(companyId).all<{ id: string; department_id: string }>();
      const usersByDept = new Map<string, string[]>();
      for (const u of deptUsers.results || []) {
        if (!usersByDept.has(u.department_id)) usersByDept.set(u.department_id, []);
        usersByDept.get(u.department_id)!.push(u.id);
      }

      const wiStmts: any[] = [];
      const taskStmts: any[] = [];
      let wiCounter = 0;
      let taskCounter = 0;

      // Only create workflow data for active (non-terminal) RFQs
      const activeStatuses = ['new', 'reviewing', 'parallel_review', 'consolidation', 'costing', 'management_review', 'quote_ready', 'quote_sent'];

      for (let i = 0; i < rfqs.length; i++) {
        const r = rfqs[i];
        if (!activeStatuses.includes(r.status)) continue;

        const targetSeq = STATUS_TO_SEQUENCE[r.status] || 1;
        // Find the step closest to the target sequence
        const currentStep = steps.find((s: any) => s.sequence >= targetSeq) || steps[0];

        // Create workflow_instance
        wiCounter++;
        const wiId = `wi-demo-${String(wiCounter).padStart(4, '0')}`;
        wiStmts.push(db.prepare(
          `INSERT INTO workflow_instances (id, rfq_id, company_id, template_id, current_step_id, current_sequence, status, started_at, completed_at)
           VALUES (?, ?, ?, ?, ?, ?, 'active', ?, NULL)`
        ).bind(wiId, rfqIds[i], companyId, defaultTemplate.id, currentStep.id, currentStep.sequence, r.created_at));

        // Create rfq_department_tasks for the current step (and parallel siblings if applicable)
        const tasksToCreate: typeof steps = [];
        if (currentStep.is_parallel === 1 && currentStep.parallel_group !== null) {
          // Add all steps in the same parallel group
          tasksToCreate.push(...steps.filter((s: any) => s.parallel_group === currentStep.parallel_group));
        } else {
          tasksToCreate.push(currentStep);
        }

        for (const step of tasksToCreate) {
          taskCounter++;
          const taskId = `dt-demo-${String(taskCounter).padStart(5, '0')}`;
          // Assign to a user from this department if available
          const deptUserList = usersByDept.get(step.department_id) || [];
          const assignedTo = deptUserList.length > 0
            ? deptUserList[taskCounter % deptUserList.length]
            : null;

          const targetDate = r.due_date || r.quote_submission_due_date || null;

          taskStmts.push(db.prepare(
            `INSERT INTO rfq_department_tasks (id, company_id, rfq_id, department_id, workflow_step_id, assigned_to, assigned_by, assigned_date, target_date, status, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'assigned', ?, ?)`
          ).bind(
            taskId, companyId, rfqIds[i], step.department_id, step.id,
            assignedTo, DEMO_USER.id, r.created_at, targetDate,
            r.created_at, r.created_at
          ));
        }
      }

      // Batch insert workflow instances (20 per batch)
      for (let b = 0; b < Math.ceil(wiStmts.length / 20); b++) {
        await db.batch(wiStmts.slice(b * 20, (b + 1) * 20));
      }

      // Batch insert department tasks (20 per batch)
      for (let b = 0; b < Math.ceil(taskStmts.length / 20); b++) {
        await db.batch(taskStmts.slice(b * 20, (b + 1) * 20));
      }
    }
  }

  // ─── Final Report ────────────────────────────────────────────────────────
  const wonCount = rfqs.filter(r => r.status === 'won').length;
  const lostCount = rfqs.filter(r => r.status === 'lost').length;
  const pipelineValue = rfqs.filter(r => ['quote_sent', 'quote_submitted'].includes(r.status)).reduce((sum, r) => sum + r.estimated_value, 0);

  const report = {
    customers: CUSTOMERS.length,
    projects: PROJECTS.length,
    rfqs: rfqs.length,
    won: wonCount,
    lost: lostCount,
    pipelineValue: `₹${(pipelineValue / 10000000).toFixed(2)} Cr`,
    activeCustomers: 9,
    coolingCustomers: 2,
    dormantCustomers: 2,
    yearsSpanned: '2024-2026',
  };

  return {
    success: true,
    message: `Demo Workspace Generated Successfully — ${rfqs.length} RFQs, ${CUSTOMERS.length} customers, ${PROJECTS.length} projects spanning 2024-2026`,
    report,
  };
}
