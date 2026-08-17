globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { env } from "cloudflare:workers";
//#region src/lib/subscription/engine.ts
async function upgradePlan(db, companyId, newPlanId, billingCycle) {
	const current = await db.prepare(`SELECT s.id, sp.tier as current_tier FROM subscriptions s JOIN subscription_plans sp ON s.plan_id = sp.id WHERE s.company_id = ? AND s.status IN ('trial','active') ORDER BY s.created_at DESC LIMIT 1`).bind(companyId).first();
	const newPlan = await db.prepare(`SELECT tier FROM subscription_plans WHERE id = ?`).bind(newPlanId).first();
	if (!newPlan) return {
		success: false,
		error: "Invalid plan."
	};
	if (current && newPlan.tier <= current.current_tier) return {
		success: false,
		error: "Can only upgrade to a higher plan."
	};
	const now = (/* @__PURE__ */ new Date()).toISOString().slice(0, 19).replace("T", " ");
	const periodEnd = billingCycle === "yearly" ? new Date(Date.now() + 365 * 864e5) : new Date(Date.now() + 30 * 864e5);
	if (current) await db.prepare(`UPDATE subscriptions SET plan_id = ?, status = 'active', billing_cycle = ?, current_period_start = ?, current_period_end = ?, updated_at = ? WHERE id = ?`).bind(newPlanId, billingCycle, now, periodEnd.toISOString().slice(0, 19).replace("T", " "), now, current.id).run();
	else await db.prepare(`INSERT INTO subscriptions (id, company_id, plan_id, status, billing_cycle, current_period_start, current_period_end, created_at, updated_at) VALUES (?,?,?,'active',?,?,?,?,?)`).bind(crypto.randomUUID(), companyId, newPlanId, billingCycle, now, periodEnd.toISOString().slice(0, 19).replace("T", " "), now, now).run();
	await db.prepare(`INSERT INTO subscription_logs (id, company_id, action, details) VALUES (?,?,'plan_upgraded',?)`).bind(crypto.randomUUID(), companyId, JSON.stringify({
		plan: newPlanId,
		cycle: billingCycle
	})).run();
	return { success: true };
}
async function getSubscriptionInfo(db, companyId) {
	const row = await db.prepare(`SELECT s.*, sp.plan_code, sp.plan_name, sp.max_users, sp.max_rfqs, sp.max_customers, sp.max_storage_gb, sp.features FROM subscriptions s JOIN subscription_plans sp ON s.plan_id = sp.id WHERE s.company_id = ? ORDER BY s.created_at DESC LIMIT 1`).bind(companyId).first();
	if (!row) return null;
	const u = await db.prepare(`SELECT * FROM tenant_usage WHERE company_id = ?`).bind(companyId).first() || {
		users_count: 0,
		rfqs_count: 0,
		customers_count: 0,
		storage_bytes: 0
	};
	const pct = (used, limit) => limit <= 0 ? 0 : Math.round(used / limit * 100);
	const trialDays = row.trial_end_date ? Math.max(0, Math.ceil((new Date(row.trial_end_date).getTime() - Date.now()) / 864e5)) : null;
	return {
		plan_code: row.plan_code,
		plan_name: row.plan_name,
		status: row.status,
		trial_days_remaining: trialDays,
		current_period_end: row.current_period_end,
		limits: {
			max_users: row.max_users,
			max_rfqs: row.max_rfqs,
			max_customers: row.max_customers,
			max_storage_gb: row.max_storage_gb,
			features: JSON.parse(row.features)
		},
		usage: {
			users: {
				used: u.users_count,
				limit: row.max_users,
				pct: row.max_users > 0 ? pct(u.users_count, row.max_users) : 0
			},
			rfqs: {
				used: u.rfqs_count,
				limit: row.max_rfqs,
				pct: row.max_rfqs > 0 ? pct(u.rfqs_count, row.max_rfqs) : 0
			},
			customers: {
				used: u.customers_count,
				limit: row.max_customers,
				pct: row.max_customers > 0 ? pct(u.customers_count, row.max_customers) : 0
			},
			storage: {
				used_bytes: u.storage_bytes,
				limit_bytes: row.max_storage_gb > 0 ? row.max_storage_gb * 1073741824 : -1,
				pct: row.max_storage_gb > 0 ? pct(u.storage_bytes, row.max_storage_gb * 1073741824) : 0
			}
		}
	};
}
//#endregion
//#region src/pages/workspace/api/subscription.ts
var subscription_exports = /* @__PURE__ */ __exportAll({
	GET: () => GET,
	POST: () => POST,
	prerender: () => false
});
var json = (d, s = 200) => new Response(JSON.stringify(d), {
	status: s,
	headers: { "Content-Type": "application/json" }
});
var GET = async ({ locals }) => {
	const user = locals.user;
	if (!user) return json({ error: "Unauthorized" }, 401);
	if (!user.company_id) return json({ error: "No workspace" }, 403);
	try {
		return json(await getSubscriptionInfo(env.DB, user.company_id) || { error: "No subscription" });
	} catch (e) {
		return json({ error: e.message }, 500);
	}
};
var POST = async ({ locals, request }) => {
	const user = locals.user;
	if (!user) return json({ error: "Unauthorized" }, 401);
	if (!user.company_id) return json({ error: "No workspace" }, 403);
	if (user.role !== "admin" && user.role !== "owner") return json({ error: "Admin only" }, 403);
	const body = await request.json();
	try {
		const result = await upgradePlan(env.DB, user.company_id, body.plan_id, body.billing_cycle);
		return json(result, result.success ? 200 : 400);
	} catch (e) {
		return json({ error: e.message }, 500);
	}
};
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/api/subscription@_@ts
var page = () => subscription_exports;
//#endregion
export { page };
