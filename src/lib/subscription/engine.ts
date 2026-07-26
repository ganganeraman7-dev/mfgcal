/**
 * MfgCal SaaS Subscription, Licensing & Feature Gating Engine v1.0
 */

// ============================================================
// TYPES
// ============================================================

export type PlanCode = 'free_trial' | 'starter' | 'professional' | 'enterprise';
export type SubStatus = 'trial' | 'active' | 'expired' | 'cancelled' | 'suspended';
export type BillingCycle = 'monthly' | 'yearly';

export type Feature =
  | 'rfq_management' | 'customer_management' | 'basic_dashboard' | 'basic_reports'
  | 'email_notifications' | 'reports' | 'customer_intelligence'
  | 'advanced_analytics' | 'workflow_templates' | 'revision_management'
  | 'custom_fields' | 'advanced_reports' | 'forecasting'
  | 'sso' | 'multi_plant' | 'custom_branding' | 'api_access'
  | 'dedicated_support' | 'custom_workflows';

export interface PlanLimits {
  max_users: number;      // -1 = unlimited
  max_rfqs: number;
  max_customers: number;
  max_storage_gb: number;
  features: Feature[];
}

export interface UsageStatus {
  users: { used: number; limit: number; pct: number };
  rfqs: { used: number; limit: number; pct: number };
  customers: { used: number; limit: number; pct: number };
  storage: { used_bytes: number; limit_bytes: number; pct: number };
}

export interface SubscriptionInfo {
  plan_code: PlanCode;
  plan_name: string;
  status: SubStatus;
  trial_days_remaining: number | null;
  current_period_end: string | null;
  limits: PlanLimits;
  usage: UsageStatus;
}

// ============================================================
// FEATURE GATING
// ============================================================

export async function hasFeature(db: D1Database, companyId: string, feature: Feature): Promise<boolean> {
  const sub = await db.prepare(`SELECT sp.features FROM subscriptions s JOIN subscription_plans sp ON s.plan_id = sp.id WHERE s.company_id = ? AND s.status IN ('trial','active') ORDER BY s.created_at DESC LIMIT 1`).bind(companyId).first<{ features: string }>();
  if (!sub) return false;
  const features: string[] = JSON.parse(sub.features);
  return features.includes(feature);
}

export async function getPlanLimits(db: D1Database, companyId: string): Promise<PlanLimits | null> {
  const row = await db.prepare(`SELECT sp.max_users, sp.max_rfqs, sp.max_customers, sp.max_storage_gb, sp.features FROM subscriptions s JOIN subscription_plans sp ON s.plan_id = sp.id WHERE s.company_id = ? AND s.status IN ('trial','active') ORDER BY s.created_at DESC LIMIT 1`).bind(companyId).first<any>();
  if (!row) return null;
  return { max_users: row.max_users, max_rfqs: row.max_rfqs, max_customers: row.max_customers, max_storage_gb: row.max_storage_gb, features: JSON.parse(row.features) };
}

// ============================================================
// LICENSE ENFORCEMENT
// ============================================================

export async function canCreateUser(db: D1Database, companyId: string): Promise<{ allowed: boolean; message?: string }> {
  const limits = await getPlanLimits(db, companyId);
  if (!limits) return { allowed: false, message: 'No active subscription.' };
  if (limits.max_users === -1) return { allowed: true };
  const usage = await db.prepare(`SELECT users_count FROM tenant_usage WHERE company_id = ?`).bind(companyId).first<{ users_count: number }>();
  if ((usage?.users_count || 0) >= limits.max_users) return { allowed: false, message: `User limit reached (${limits.max_users}). Upgrade your plan.` };
  return { allowed: true };
}

export async function canCreateRfq(db: D1Database, companyId: string): Promise<{ allowed: boolean; message?: string }> {
  const limits = await getPlanLimits(db, companyId);
  if (!limits) return { allowed: false, message: 'No active subscription.' };
  if (limits.max_rfqs === -1) return { allowed: true };
  const usage = await db.prepare(`SELECT rfqs_count FROM tenant_usage WHERE company_id = ?`).bind(companyId).first<{ rfqs_count: number }>();
  if ((usage?.rfqs_count || 0) >= limits.max_rfqs) return { allowed: false, message: `RFQ limit reached (${limits.max_rfqs}). Upgrade your plan.` };
  return { allowed: true };
}

export async function canCreateCustomer(db: D1Database, companyId: string): Promise<{ allowed: boolean; message?: string }> {
  const limits = await getPlanLimits(db, companyId);
  if (!limits) return { allowed: false, message: 'No active subscription.' };
  if (limits.max_customers === -1) return { allowed: true };
  const usage = await db.prepare(`SELECT customers_count FROM tenant_usage WHERE company_id = ?`).bind(companyId).first<{ customers_count: number }>();
  if ((usage?.customers_count || 0) >= limits.max_customers) return { allowed: false, message: `Customer limit reached (${limits.max_customers}). Upgrade your plan.` };
  return { allowed: true };
}

export async function canUploadFile(db: D1Database, companyId: string, fileSizeBytes: number): Promise<{ allowed: boolean; message?: string }> {
  const limits = await getPlanLimits(db, companyId);
  if (!limits) return { allowed: false, message: 'No active subscription.' };
  if (limits.max_storage_gb === -1) return { allowed: true };
  const usage = await db.prepare(`SELECT storage_bytes FROM tenant_usage WHERE company_id = ?`).bind(companyId).first<{ storage_bytes: number }>();
  const limitBytes = limits.max_storage_gb * 1073741824;
  if ((usage?.storage_bytes || 0) + fileSizeBytes > limitBytes) return { allowed: false, message: `Storage limit reached (${limits.max_storage_gb} GB). Upgrade your plan.` };
  return { allowed: true };
}

// ============================================================
// SUBSCRIPTION MANAGEMENT
// ============================================================

export async function createTrialSubscription(db: D1Database, companyId: string): Promise<string> {
  const subId = crypto.randomUUID();
  const now = new Date();
  const trialEnd = new Date(now.getTime() + 14 * 86400000);
  const ts = now.toISOString().slice(0, 19).replace('T', ' ');

  await db.batch([
    db.prepare(`INSERT INTO subscriptions (id, company_id, plan_id, status, trial_start_date, trial_end_date, current_period_start, current_period_end, created_at, updated_at) VALUES (?,?,'plan_trial','trial',?,?,?,?,?,?)`)
      .bind(subId, companyId, ts, trialEnd.toISOString().slice(0, 19).replace('T', ' '), ts, trialEnd.toISOString().slice(0, 19).replace('T', ' '), ts, ts),
    db.prepare(`INSERT OR REPLACE INTO tenant_usage (id, company_id, users_count, rfqs_count, customers_count, storage_bytes) VALUES (?,?,0,0,0,0)`)
      .bind(crypto.randomUUID(), companyId),
    db.prepare(`INSERT INTO subscription_logs (id, company_id, action, details) VALUES (?,?,'trial_started','14-day free trial activated')`)
      .bind(crypto.randomUUID(), companyId),
  ]);
  return subId;
}

export async function upgradePlan(db: D1Database, companyId: string, newPlanId: string, billingCycle: BillingCycle): Promise<{ success: boolean; error?: string }> {
  const current = await db.prepare(`SELECT s.id, sp.tier as current_tier FROM subscriptions s JOIN subscription_plans sp ON s.plan_id = sp.id WHERE s.company_id = ? AND s.status IN ('trial','active') ORDER BY s.created_at DESC LIMIT 1`).bind(companyId).first<any>();
  const newPlan = await db.prepare(`SELECT tier FROM subscription_plans WHERE id = ?`).bind(newPlanId).first<{ tier: number }>();
  if (!newPlan) return { success: false, error: 'Invalid plan.' };
  if (current && newPlan.tier <= current.current_tier) return { success: false, error: 'Can only upgrade to a higher plan.' };

  const now = new Date().toISOString().slice(0, 19).replace('T', ' ');
  const periodEnd = billingCycle === 'yearly' ? new Date(Date.now() + 365 * 86400000) : new Date(Date.now() + 30 * 86400000);

  if (current) {
    await db.prepare(`UPDATE subscriptions SET plan_id = ?, status = 'active', billing_cycle = ?, current_period_start = ?, current_period_end = ?, updated_at = ? WHERE id = ?`)
      .bind(newPlanId, billingCycle, now, periodEnd.toISOString().slice(0, 19).replace('T', ' '), now, current.id).run();
  } else {
    await db.prepare(`INSERT INTO subscriptions (id, company_id, plan_id, status, billing_cycle, current_period_start, current_period_end, created_at, updated_at) VALUES (?,?,?,'active',?,?,?,?,?)`)
      .bind(crypto.randomUUID(), companyId, newPlanId, billingCycle, now, periodEnd.toISOString().slice(0, 19).replace('T', ' '), now, now).run();
  }

  await db.prepare(`INSERT INTO subscription_logs (id, company_id, action, details) VALUES (?,?,'plan_upgraded',?)`)
    .bind(crypto.randomUUID(), companyId, JSON.stringify({ plan: newPlanId, cycle: billingCycle })).run();
  return { success: true };
}

// ============================================================
// USAGE TRACKING (call after each create operation)
// ============================================================

export async function incrementUsage(db: D1Database, companyId: string, field: 'users_count' | 'rfqs_count' | 'customers_count' | 'attachments_count', amount = 1): Promise<void> {
  await db.prepare(`UPDATE tenant_usage SET ${field} = ${field} + ?, updated_at = datetime('now') WHERE company_id = ?`).bind(amount, companyId).run();
}

export async function incrementStorage(db: D1Database, companyId: string, bytes: number): Promise<void> {
  await db.prepare(`UPDATE tenant_usage SET storage_bytes = storage_bytes + ?, updated_at = datetime('now') WHERE company_id = ?`).bind(bytes, companyId).run();
}

// ============================================================
// SUBSCRIPTION INFO (for dashboard display)
// ============================================================

export async function getSubscriptionInfo(db: D1Database, companyId: string): Promise<SubscriptionInfo | null> {
  const row = await db.prepare(`SELECT s.*, sp.plan_code, sp.plan_name, sp.max_users, sp.max_rfqs, sp.max_customers, sp.max_storage_gb, sp.features FROM subscriptions s JOIN subscription_plans sp ON s.plan_id = sp.id WHERE s.company_id = ? ORDER BY s.created_at DESC LIMIT 1`).bind(companyId).first<any>();
  if (!row) return null;

  const usage = await db.prepare(`SELECT * FROM tenant_usage WHERE company_id = ?`).bind(companyId).first<any>();
  const u = usage || { users_count: 0, rfqs_count: 0, customers_count: 0, storage_bytes: 0 };

  const pct = (used: number, limit: number) => limit <= 0 ? 0 : Math.round((used / limit) * 100);
  const trialDays = row.trial_end_date ? Math.max(0, Math.ceil((new Date(row.trial_end_date).getTime() - Date.now()) / 86400000)) : null;

  return {
    plan_code: row.plan_code, plan_name: row.plan_name, status: row.status,
    trial_days_remaining: trialDays, current_period_end: row.current_period_end,
    limits: { max_users: row.max_users, max_rfqs: row.max_rfqs, max_customers: row.max_customers, max_storage_gb: row.max_storage_gb, features: JSON.parse(row.features) },
    usage: {
      users: { used: u.users_count, limit: row.max_users, pct: row.max_users > 0 ? pct(u.users_count, row.max_users) : 0 },
      rfqs: { used: u.rfqs_count, limit: row.max_rfqs, pct: row.max_rfqs > 0 ? pct(u.rfqs_count, row.max_rfqs) : 0 },
      customers: { used: u.customers_count, limit: row.max_customers, pct: row.max_customers > 0 ? pct(u.customers_count, row.max_customers) : 0 },
      storage: { used_bytes: u.storage_bytes, limit_bytes: row.max_storage_gb > 0 ? row.max_storage_gb * 1073741824 : -1, pct: row.max_storage_gb > 0 ? pct(u.storage_bytes, row.max_storage_gb * 1073741824) : 0 },
    },
  };
}

// ============================================================
// TRIAL EXPIRY CRON
// ============================================================

export async function processTrialExpirations(db: D1Database): Promise<number> {
  const expired = await db.prepare(`UPDATE subscriptions SET status = 'expired', updated_at = datetime('now') WHERE status = 'trial' AND trial_end_date < datetime('now','+5 hours','+30 minutes')`).run();
  return expired.meta.changes || 0;
}

export async function sendTrialReminders(db: D1Database): Promise<number> {
  const reminders = [7, 3, 1];
  let count = 0;
  for (const days of reminders) {
    const targetDate = new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);
    const subs = await db.prepare(`SELECT s.company_id, c.contact_email, c.company_name FROM subscriptions s JOIN companies c ON s.company_id = c.id WHERE s.status = 'trial' AND date(s.trial_end_date) = ?`).bind(targetDate).all<any>();
    for (const sub of subs.results || []) {
      await db.prepare(`INSERT INTO email_queue (id, company_id, rfq_id, recipient_email, email_type, subject, status, created_at) VALUES (?,?,NULL,?,'trial_reminder',?,'pending',datetime('now'))`)
        .bind(crypto.randomUUID(), sub.company_id, sub.contact_email, `Your MfgCal trial expires in ${days} day${days > 1 ? 's' : ''}`).run();
      count++;
    }
  }
  return count;
}
