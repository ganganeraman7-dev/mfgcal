import { env } from 'cloudflare:workers';
export const prerender = false;
import type { APIRoute } from 'astro';
import { hashPassword } from '../../../lib/auth';

const json = (d: any, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { 'Content-Type': 'application/json' } });

export const POST: APIRoute = async ({ locals }) => {
  const db = env.DB;
  const companyId = 'demo_co';
  const pw = await hashPassword('demo@123');

  const users = [
    { id: 'user_rahul', name: 'Rahul Sharma', email: 'rahul@mfgcal-demo.com', role: 'sales', dept: 'Business Development' },
    { id: 'user_priya', name: 'Priya Patel', email: 'priya@mfgcal-demo.com', role: 'sales', dept: 'Business Development' },
    { id: 'user_amit', name: 'Amit Kumar', email: 'amit@mfgcal-demo.com', role: 'engineering', dept: 'Product Development' },
    { id: 'user_neha', name: 'Neha Joshi', email: 'neha@mfgcal-demo.com', role: 'engineering', dept: 'Product Development' },
    { id: 'user_vikas', name: 'Vikas Singh', email: 'vikas@mfgcal-demo.com', role: 'engineering', dept: 'Manufacturing' },
    { id: 'user_sandeep', name: 'Sandeep Verma', email: 'sandeep@mfgcal-demo.com', role: 'engineering', dept: 'Tool' },
    { id: 'user_ankit', name: 'Ankit Shah', email: 'ankit@mfgcal-demo.com', role: 'engineering', dept: 'Material' },
    { id: 'user_kunal', name: 'Kunal Desai', email: 'kunal@mfgcal-demo.com', role: 'procurement', dept: 'Sourcing' },
    { id: 'user_rohit', name: 'Rohit Mehta', email: 'rohit@mfgcal-demo.com', role: 'costing', dept: 'Costing' },
    { id: 'user_anil', name: 'Anil Kapoor', email: 'director@mfgcal-demo.com', role: 'management', dept: 'Management' },
    { id: 'user_suresh', name: 'Suresh Rao', email: 'planthead@mfgcal-demo.com', role: 'management', dept: 'Management' },
    { id: 'user_admin', name: 'Admin Demo', email: 'admin@mfgcal-demo.com', role: 'owner', dept: 'Admin' },
  ];

  // Insert users
  for (const u of users) {
    await db.prepare(`INSERT INTO users (id, email, password_hash, name, company, company_id, role, department, status, onboarding_completed, created_at, updated_at) VALUES (?,?,?,?,'MfgCal Demo',?,?,?,'active',1,datetime('now'),datetime('now'))`)
      .bind(u.id, u.email, pw, u.name, companyId, u.role, u.dept).run();
  }

  // Update company owner
  await db.prepare(`UPDATE companies SET owner_id = 'user_admin' WHERE id = ?`).bind(companyId).run();

  // Insert 50 customers
  const customers = [
    'Mercedes-Benz India','Volkswagen India','Skoda Auto India','Tata Motors','Mahindra & Mahindra',
    'Ashok Leyland','Bajaj Auto','Maruti Suzuki','Hyundai Motor India','Kia India',
    'Bosch India','ZF Group India','Forvia (Faurecia)','Valeo India','Magna International',
    'Lear Corporation','Gestamp India','Brose India','Yazaki India','Motherson Group',
    'Continental Automotive','Denso India','Schaeffler India','SKF India','Minda Industries',
    'Sona BLW Precision','Bharat Forge','Endurance Technologies','Sundaram Clayton','John Deere India',
    'Alstom India','Gabriel India','Jamna Auto Industries','Alicon Castalloy','Sandhar Technologies',
    'Lumax Industries','Craftsman Automation','Godrej Precision','Jay Engineering','Precision Auto',
    'Sharda Motor','Steel Strips Wheels','Suprajit Engineering','Setco Automotive','Sundaram Brake',
    'Indo Toolings','MG Motor India','TAFE','Eicher Motors','Cummins India',
  ];
  const types = ['oem','oem','oem','oem','oem','oem','oem','oem','oem','oem','tier1','tier1','tier1','tier1','tier1','tier1','tier1','tier1','tier1','tier1','tier1','tier1','tier1','tier1','tier1','tier1','tier1','tier1','tier1','oem','oem','tier2','tier2','tier2','tier2','tier2','tier2','tier2','tier2','tier2','tier2','tier2','tier2','tier2','tier2','tier2','oem','oem','oem','oem'];

  for (let i = 0; i < customers.length; i++) {
    await db.prepare(`INSERT INTO customers (id, user_id, company_id, company_name, contact_person, email, status) VALUES (?,?,?,?,?,?,'active')`)
      .bind(`cust_${i}`, 'user_rahul', companyId, customers[i], `Contact ${i+1}`, `contact@${customers[i].toLowerCase().replace(/[^a-z]/g,'').slice(0,10)}.com`).run();
  }

  // Insert 300 RFQs across 2025-2026 with age-aware status assignment
  const parts = ['Front Bumper Bracket LH','Door Hinge Upper','Cross Member Assembly','Reinforcement Panel','A-Pillar Inner','Seat Cross Member','Engine Mounting Bracket','Battery Tray Assembly','Suspension Tower','Steering Column Bracket','ECU Housing','Motor Housing','Clutch Housing','Oil Sump','Throttle Body','ABS Bracket','Caliper Bracket','Exhaust Hanger','Fuel Filler Bracket','Radiator Support'];
  const priorities = ['low','normal','high','critical'];
  const processes = ['press_parts','injection_molding','machining','fabrication','casting','assembly'];
  const seqByMonth: Record<string, number> = {};
  let rfqCount = 0;

  // Today-relative: seed generates dates around "today" for realistic KPIs
  const TODAY = new Date(); 
  const toISO = (d: Date) => d.toISOString().slice(0,10);
  const addD = (d: Date, days: number) => { const r = new Date(d); r.setDate(r.getDate()+days); return r; };

  const yearDist = [{y:2025,c:100},{y:2026,c:200}];
  for (const {y, c} of yearDist) {
    const maxMonth = y === 2026 ? TODAY.getMonth() + 1 : 12;
    for (let i = 0; i < c; i++) {
      const m = Math.floor(Math.random() * maxMonth) + 1;
      const key = `${y}-${String(m).padStart(2,'0')}`;
      seqByMonth[key] = (seqByMonth[key] || 0) + 1;
      const rfqNum = `RFQ-${y}-${String(m).padStart(2,'0')}-${String(seqByMonth[key]).padStart(4,'0')}`;
      const d = Math.floor(Math.random() * 28) + 1;
      const received = `${y}-${String(m).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
      const recvDate = new Date(received + 'T00:00:00Z');
      const dueDays = 10 + Math.floor(Math.random()*35);
      const dueD = addD(recvDate, dueDays);
      const due = toISO(dueD);
      const cIdx = Math.floor(Math.random() * 50);
      const value = 50000 + Math.floor(Math.random() * 24950000);

      // Age-aware status: older RFQs should be closed
      const ageInDays = Math.floor((TODAY.getTime() - recvDate.getTime()) / 86400000);
      let status: string;
      if (ageInDays > 120) {
        // Old: mostly won/lost
        const r = Math.random();
        status = r < 0.45 ? 'won' : r < 0.80 ? 'lost' : r < 0.90 ? 'quote_sent' : 'archived';
      } else if (ageInDays > 45) {
        // Mid-age: mixed pipeline
        const r = Math.random();
        status = r < 0.25 ? 'won' : r < 0.40 ? 'lost' : r < 0.55 ? 'quote_sent' : r < 0.70 ? 'quote_ready' : r < 0.85 ? 'costing' : 'reviewing';
      } else if (ageInDays > 14) {
        // Recent: active pipeline
        const r = Math.random();
        status = r < 0.10 ? 'won' : r < 0.15 ? 'lost' : r < 0.30 ? 'quote_sent' : r < 0.50 ? 'costing' : r < 0.70 ? 'reviewing' : 'parallel_review';
      } else {
        // Very recent: early stages (creation is instant → owned by Product Development, never 'new')
        const r = Math.random();
        status = r < 0.40 ? 'reviewing' : r < 0.70 ? 'parallel_review' : 'costing';
      }

      await db.prepare(`INSERT INTO rfqs (id, user_id, company_id, rfq_number, customer_id, part_name, manufacturing_process, priority, status, estimated_value, currency_code, rfq_received_date, due_date, quote_submission_due_date, created_by, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,datetime('now'),datetime('now'))`)
        .bind(`rfq_${rfqCount}`, 'user_rahul', companyId, rfqNum, `cust_${cIdx}`, parts[Math.floor(Math.random()*parts.length)], processes[Math.floor(Math.random()*processes.length)], priorities[Math.floor(Math.random()*priorities.length)], status, value, 'INR', received, due, due, 'user_rahul').run();
      rfqCount++;
    }
  }

  return json({ success: true, users: users.length, customers: customers.length, rfqs: rfqCount });
};
