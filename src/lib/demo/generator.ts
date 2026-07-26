/**
 * MfgCal Demo Seed Generator v1.0
 * Generates 300+ RFQs, 50 customers, tasks, quotations, revisions, etc.
 * Designed for realistic multi-year manufacturing demo environment.
 */

import { DEMO_COMPANY, DEMO_DEPARTMENTS, DEMO_USERS, DEMO_CUSTOMERS, PRODUCT_TYPES, PROCESSES, PRIORITIES, STATUSES, PART_NAMES, REVISION_REASONS, REJECTION_REASONS, CLARIFICATION_REASONS, LOSS_CATEGORIES } from './constants';

function id() { return crypto.randomUUID(); }
function pick<T>(arr: T[]): T { return arr[Math.floor(Math.random() * arr.length)]; }
function randInt(min: number, max: number) { return Math.floor(Math.random() * (max - min + 1)) + min; }
function randFloat(min: number, max: number) { return Math.round((Math.random() * (max - min) + min) * 100) / 100; }

/** All demo users use password: demo@123 */
export const DEMO_PASSWORD = 'demo@123';

async function hashDemoPassword(): Promise<string> {
  const encoder = new TextEncoder();
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const keyMaterial = await crypto.subtle.importKey('raw', encoder.encode(DEMO_PASSWORD), 'PBKDF2', false, ['deriveBits']);
  const hash = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: 100_000, hash: 'SHA-256' }, keyMaterial, 256);
  const saltHex = Array.from(salt).map(b => b.toString(16).padStart(2, '0')).join('');
  const hashHex = Array.from(new Uint8Array(hash)).map(b => b.toString(16).padStart(2, '0')).join('');
  return `pbkdf2:100000:${saltHex}:${hashHex}`;
}
function date(year: number, month?: number): string {
  const m = month ?? randInt(1, 12);
  const d = randInt(1, 28);
  return `${year}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}
function addDays(d: string, days: number): string {
  const dt = new Date(d); dt.setDate(dt.getDate() + days);
  return dt.toISOString().slice(0, 10);
}

export interface SeedResult { companies: number; users: number; customers: number; rfqs: number; tasks: number; quotations: number; revisions: number }

export async function seedDemoWorkspace(db: D1Database): Promise<SeedResult> {
  const companyId = DEMO_COMPANY.id;
  const stats = { companies: 1, users: 0, customers: 0, rfqs: 0, tasks: 0, quotations: 0, revisions: 0 };

  // 1. Company
  await db.prepare(`INSERT OR REPLACE INTO companies (id, company_code, company_name, industry, gst_number, city, state, country, contact_person, contact_email, contact_phone, subscription_plan, workspace_status, use_dynamic_workflow) VALUES (?,?,?,?,?,?,?,'India',?,?,?,'professional','active',1)`)
    .bind(companyId, DEMO_COMPANY.code, DEMO_COMPANY.name, DEMO_COMPANY.industry, DEMO_COMPANY.gst, DEMO_COMPANY.city, DEMO_COMPANY.state, DEMO_COMPANY.contact, DEMO_COMPANY.email, DEMO_COMPANY.phone).run();

  // 2. Departments
  const deptIds: Record<string, string> = {};
  for (const dept of DEMO_DEPARTMENTS) {
    const did = id();
    deptIds[dept.code] = did;
    await db.prepare(`INSERT OR REPLACE INTO departments (id, company_id, department_code, department_name, is_active) VALUES (?,?,?,?,1)`)
      .bind(did, companyId, dept.code, dept.name).run();
  }

  // 3. Users
  const userIds: Record<string, string> = {};
  const usersByDept: Record<string, string[]> = {};
  const passwordHash = await hashDemoPassword();
  for (const u of DEMO_USERS) {
    const uid = id();
    userIds[u.code] = uid;
    if (!usersByDept[u.dept]) usersByDept[u.dept] = [];
    usersByDept[u.dept].push(uid);
    await db.prepare(`INSERT OR REPLACE INTO users (id, company_id, department_id, employee_code, first_name, last_name, email, password_hash, is_active) VALUES (?,?,?,?,?,?,?,?,1)`)
      .bind(uid, companyId, deptIds[u.dept], u.code, u.first, u.last, u.email, passwordHash).run();
    stats.users++;
  }

  // 4. Customers (50)
  const customerIds: string[] = [];
  for (let i = 0; i < DEMO_CUSTOMERS.length; i++) {
    const c = DEMO_CUSTOMERS[i];
    const cid = id();
    customerIds.push(cid);
    const code = `CUST${String(i + 1).padStart(3, '0')}`;
    await db.prepare(`INSERT OR REPLACE INTO customers (id, company_id, customer_code, customer_name, customer_type, industry, city, state, country, status, health_status, health_score, primary_contact_name, primary_contact_email) VALUES (?,?,?,?,?,?,?,?,'India','active',?,?,?,?)`)
      .bind(cid, companyId, code, c.name, c.type, c.industry, c.city, c.state, i < 20 ? 'active' : i < 35 ? 'cooling' : i < 45 ? 'dormant' : 'at_risk', randInt(20, 95), `Contact ${i + 1}`, `contact${i + 1}@${c.name.toLowerCase().replace(/[^a-z]/g, '')}.com`).run();
    stats.customers++;
  }

  // 5. RFQs (300 across 2025-2027)
  const rfqIds: string[] = [];
  const yearDistribution = [{ year: 2025, count: 100 }, { year: 2026, count: 130 }, { year: 2027, count: 70 }];
  let seqByMonth: Record<string, number> = {};

  for (const { year, count } of yearDistribution) {
    for (let i = 0; i < count; i++) {
      const rfqId = id();
      rfqIds.push(rfqId);
      const month = randInt(1, year === 2027 ? 6 : 12);
      const key = `${year}-${String(month).padStart(2, '0')}`;
      seqByMonth[key] = (seqByMonth[key] || 0) + 1;
      const rfqNumber = `RFQ-${year}-${String(month).padStart(2, '0')}-${String(seqByMonth[key]).padStart(4, '0')}`;

      const receivedDate = date(year, month);
      const dueDate = addDays(receivedDate, randInt(10, 45));
      const customerId = pick(customerIds);
      const status = pick(STATUSES);
      const priority = pick(PRIORITIES);
      const process = pick(PROCESSES);
      const productType = pick(PRODUCT_TYPES);
      const partName = pick(PART_NAMES);
      const value = randInt(50000, 25000000);
      const ownerId = pick(usersByDept['BD']);
      const devId = pick(usersByDept['PD']);
      const age = Math.floor((Date.now() - new Date(receivedDate).getTime()) / 86400000);

      await db.prepare(`INSERT INTO rfqs (id, company_id, internal_rfq_number, customer_id, customer_rfq_number, customer_part_number, customer_drawing_number, industry, product_type, manufacturing_process, part_name, annual_volume, rfq_received_date, quote_due_date, business_potential, priority, current_status, revision_count, rfq_owner_id, assigned_development_user_id, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,0,?,?,?,?)`)
        .bind(rfqId, companyId, rfqNumber, customerId, `CUST-RFQ-${randInt(1000, 9999)}`, `PN-${randInt(10000, 99999)}`, `DWG-${randInt(1000, 9999)}-A`, pick(['automotive', 'commercial_vehicle', 'agriculture', 'industrial']), productType, process, partName, randInt(5000, 500000), receivedDate, dueDate, value, priority, status, ownerId, devId, ownerId, `${receivedDate} 09:${String(randInt(0, 59)).padStart(2, '0')}:00`).run();

      // Tasks for RFQs in department_reviews or later
      if (['department_reviews', 'development_consolidation', 'pricing_review', 'management_review', 'quote_preparation', 'quote_submitted', 'won', 'lost'].includes(status)) {
        const reviewDepts = ['MFG_ENG', 'TOOL_ENG', 'MATERIAL', 'SOURCING'];
        for (const dept of reviewDepts) {
          const assignedTo = pick(usersByDept[dept] || usersByDept['PD']);
          const taskStatus = status === 'department_reviews' ? pick(['assigned', 'in_progress', 'completed', 'overdue']) : 'completed';
          const targetDate = addDays(receivedDate, randInt(5, 15));
          const completedDate = taskStatus === 'completed' ? addDays(targetDate, randInt(-2, 5)) : null;
          await db.prepare(`INSERT INTO rfq_department_tasks (id, company_id, rfq_id, department_id, assigned_to, assigned_by, assigned_date, target_date, actual_completion_date, status) VALUES (?,?,?,?,?,?,?,?,?,?)`)
            .bind(id(), companyId, rfqId, deptIds[dept], assignedTo, pick(usersByDept['PD']), addDays(receivedDate, 2), targetDate, completedDate, taskStatus).run();
          stats.tasks++;
        }
      }

      // Outcomes for won/lost
      if (status === 'won' || status === 'lost') {
        const outcomeDate = addDays(dueDate, randInt(0, 30));
        await db.prepare(`INSERT INTO rfq_outcomes (id, company_id, rfq_id, outcome, outcome_date, business_value, loss_reason, loss_category, created_by) VALUES (?,?,?,?,?,?,?,?,?)`)
          .bind(id(), companyId, rfqId, status, outcomeDate, status === 'won' ? value : null, status === 'lost' ? pick(REJECTION_REASONS) : null, status === 'lost' ? pick(LOSS_CATEGORIES) : null, ownerId).run();
      }

      stats.rfqs++;
    }
  }

  // 6. Revisions (75 RFQs get revisions)
  const rfqsForRevision = rfqIds.slice(0, 75);
  for (const rfqId of rfqsForRevision) {
    const revCount = randInt(1, 3);
    for (let r = 1; r <= revCount; r++) {
      await db.prepare(`INSERT INTO rfq_revisions (id, company_id, rfq_id, revision_number, revision_reason, created_by, affected_departments, revision_status) VALUES (?,?,?,?,?,?,?,?)`)
        .bind(id(), companyId, rfqId, r, pick(REVISION_REASONS), pick(usersByDept['BD']), JSON.stringify(['MFG_ENG', 'TOOL_ENG']), r === revCount ? 'pending' : 'completed').run();
      stats.revisions++;
    }
    await db.prepare(`UPDATE rfqs SET revision_count = ? WHERE id = ?`).bind(revCount, rfqId).run();
  }

  // 7. Quotations (250)
  const wonLostRfqs = rfqIds.slice(0, 250);
  for (let i = 0; i < wonLostRfqs.length; i++) {
    const rfqId = wonLostRfqs[i];
    const year = i < 100 ? 2025 : i < 200 ? 2026 : 2027;
    const month = randInt(1, 12);
    const quoNum = `QUO-${year}-${String(month).padStart(2, '0')}-${String(i + 1).padStart(4, '0')}`;
    const price = randFloat(25, 850);
    const quoStatus = i < 80 ? 'won' : i < 150 ? 'lost' : i < 220 ? 'submitted' : 'draft';
    await db.prepare(`INSERT INTO quotations (id, company_id, rfq_id, cost_sheet_id, quotation_number, revision, quoted_price, tooling_price, annual_volume, status, created_by, created_at) VALUES (?,?,?,?,?,0,?,?,?,?,?,?)`)
      .bind(id(), companyId, rfqId, id(), quoNum, price, randInt(100000, 5000000), randInt(10000, 500000), quoStatus, pick(usersByDept['PRICING']), `${year}-${String(month).padStart(2, '0')}-${String(randInt(1, 28)).padStart(2, '0')} 10:00:00`).run();
    stats.quotations++;
  }

  // 8. Activity logs (sample)
  for (let i = 0; i < 100; i++) {
    await db.prepare(`INSERT INTO rfq_activity_logs (id, company_id, rfq_id, action_type, new_value, performed_by, performed_at) VALUES (?,?,?,?,?,?,?)`)
      .bind(id(), companyId, pick(rfqIds), pick(['rfq.created', 'rfq.status_changed', 'task.assigned', 'task.completed', 'outcome.recorded']), '{}', pick(Object.values(userIds)), `${date(2026)} ${String(randInt(8, 18)).padStart(2, '0')}:${String(randInt(0, 59)).padStart(2, '0')}:00`).run();
  }

  // 9. Notifications (sample)
  for (let i = 0; i < 50; i++) {
    await db.prepare(`INSERT INTO notifications (id, company_id, user_id, rfq_id, notification_type, title, message, is_read, created_at) VALUES (?,?,?,?,?,?,?,?,?)`)
      .bind(id(), companyId, pick(Object.values(userIds)), pick(rfqIds), pick(['task_assigned', 'rfq_created', 'escalation_notice', 'management_approved']), 'Demo Notification', 'This is a demo notification.', randInt(0, 1), `${date(2026)} 10:00:00`).run();
  }

  return stats;
}

// ============================================================
// RESET DEMO (wipe and re-seed)
// ============================================================

export async function resetDemoWorkspace(db: D1Database): Promise<SeedResult> {
  const companyId = DEMO_COMPANY.id;
  // Delete in reverse dependency order
  const tables = ['notifications', 'rfq_activity_logs', 'rfq_outcomes', 'quotations', 'rfq_revisions', 'rfq_department_tasks', 'rfq_department_targets', 'rfq_status_history', 'rfqs', 'customers', 'users', 'departments'];
  for (const table of tables) {
    await db.prepare(`DELETE FROM ${table} WHERE company_id = ?`).bind(companyId).run();
  }
  await db.prepare(`DELETE FROM companies WHERE id = ?`).bind(companyId).run();
  return seedDemoWorkspace(db);
}
