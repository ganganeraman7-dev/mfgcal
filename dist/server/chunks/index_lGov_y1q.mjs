globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { _ as addAttribute, d as renderTemplate, h as maybeRenderHead, i as renderComponent, w as createAstro } from "./server_fpG5QRiL.mjs";
import { t as createComponent } from "./compiler_CVfhnrbZ.mjs";
import { t as $$WorkspaceLayout } from "./WorkspaceLayout_P4n7uLxt.mjs";
import { n as getStatusFromDays } from "./status_AwrOq4Ou.mjs";
import { n as formatCompactCurrency, r as formatCurrency } from "./currency_CizZX6rH.mjs";
import { l as todayIST, o as isRfqValueVisible } from "./rfq-filters_D9WueRMs.mjs";
import { n as getClientIp, r as logAudit } from "./audit_BpYC0cKo.mjs";
import { env } from "cloudflare:workers";
//#region src/pages/workspace/customers/index.astro
var customers_exports = /* @__PURE__ */ __exportAll({
	default: () => $$Index,
	file: () => $$file,
	prerender: () => false,
	url: () => $$url
});
createAstro("https://mfgcal.com");
var $$Index = createComponent(async ($$result, $$props, $$slots) => {
	const Astro = $$result.createAstro($$props, $$slots);
	Astro.self = $$Index;
	const user = Astro.locals.user;
	const can = Astro.locals.can;
	if (!can("customers", "view")) return Astro.redirect("/workspace/403/");
	const db = env.DB;
	const defaultCurrency = (await db.prepare("SELECT default_currency FROM user_settings WHERE user_id = ?").bind(user.id).first())?.default_currency || "INR";
	const search = Astro.url.searchParams.get("q") || "";
	if (Astro.request.method === "POST") {
		const form = await Astro.request.formData();
		const action = form.get("action")?.toString();
		if (action === "create") {
			const company_name = form.get("company_name")?.toString().trim() || "";
			const contact_person = form.get("contact_person")?.toString().trim() || null;
			const email = form.get("email")?.toString().trim() || null;
			const phone = form.get("phone")?.toString().trim() || null;
			const notes = form.get("notes")?.toString().trim() || null;
			if (company_name) {
				const id = crypto.randomUUID();
				await db.prepare("INSERT INTO customers (id, user_id, company_name, contact_person, email, phone, notes) VALUES (?, ?, ?, ?, ?, ?, ?)").bind(id, user.id, company_name, contact_person, email, phone, notes).run();
				await logAudit(db, {
					userId: user.id,
					userEmail: user.email,
					action: "customer.created",
					entityType: "customer",
					entityId: id,
					newValue: { company_name },
					ipAddress: getClientIp(Astro.request)
				});
			}
			return Astro.redirect("/workspace/customers/");
		}
		if (action === "delete") {
			const id = form.get("id")?.toString();
			if (id) {
				await db.prepare("DELETE FROM customers WHERE id = ? AND company_id = ?").bind(id, user.company_id).run();
				await logAudit(db, {
					userId: user.id,
					userEmail: user.email,
					action: "customer.deleted",
					entityType: "customer",
					entityId: id,
					ipAddress: getClientIp(Astro.request)
				});
			}
			return Astro.redirect("/workspace/customers/");
		}
	}
	let customers;
	if (search) customers = await db.prepare("SELECT * FROM customers WHERE company_id = ? AND (company_name LIKE ? OR contact_person LIKE ?) ORDER BY company_name").bind(user.company_id, `%${search}%`, `%${search}%`).all();
	else customers = await db.prepare("SELECT * FROM customers WHERE company_id = ? ORDER BY company_name").bind(user.company_id).all();
	const today = todayIST();
	const customerStats = {};
	const customerRfqs = {};
	const customerContacts = {};
	let activeCount = 0, coolingCount = 0, dormantCount = 0;
	const allRfqs = await db.prepare("SELECT id, rfq_number, part_name, status, estimated_value, total_quote_value, currency_code, due_date, created_at, customer_id FROM rfqs WHERE company_id = ? ORDER BY created_at DESC").bind(user.company_id).all();
	for (const r of allRfqs.results || []) {
		if (!customerRfqs[r.customer_id]) customerRfqs[r.customer_id] = [];
		customerRfqs[r.customer_id].push(r);
	}
	let allContacts = [];
	try {
		allContacts = (await db.prepare("SELECT * FROM customer_contacts WHERE company_id = ? ORDER BY contact_type, name").bind(user.company_id).all()).results || [];
	} catch (_) {}
	for (const ct of allContacts) {
		if (!customerContacts[ct.customer_id]) customerContacts[ct.customer_id] = [];
		customerContacts[ct.customer_id].push(ct);
	}
	const OWNER_LABELS = {
		new: "Business Development",
		rfq_received: "Business Development",
		reviewing: "Product Development",
		rfq_preparation: "Product Development",
		parallel_review: "Product Development",
		department_reviews: "Product Development",
		consolidation: "Product Development",
		development_consolidation: "Product Development",
		costing: "Customer Pricing",
		pricing_review: "Customer Pricing",
		management_review: "Management Review",
		quote_ready: "Customer Pricing",
		quote_sent: "Customer Pricing",
		quote_submitted: "Customer Pricing",
		won: "Business Development",
		lost: "Business Development",
		hold: "Management Review",
		cancelled: "Management Review"
	};
	for (const c of customers.results) {
		const rfqList = customerRfqs[c.id] || [];
		let total = 0, won = 0, lost = 0, active = 0, totalValue = 0, wonValue = 0, pipelineValue = 0;
		let lastRfqDate = null;
		for (const r of rfqList) {
			total++;
			const val = Number(r.total_quote_value) || Number(r.estimated_value) || 0;
			totalValue += val;
			if (r.status === "won") {
				won++;
				wonValue += val;
			} else if (r.status === "lost") lost++;
			else {
				active++;
				if (r.status === "quote_sent" || r.status === "quote_submitted") pipelineValue += val;
			}
			if (!lastRfqDate || r.created_at > lastRfqDate) lastRfqDate = r.created_at;
		}
		const lastRfqDateStr = lastRfqDate?.slice(0, 10) || null;
		const daysSince = lastRfqDateStr ? Math.floor(((/* @__PURE__ */ new Date(today + "T00:00:00Z")).getTime() - (/* @__PURE__ */ new Date(lastRfqDateStr + "T00:00:00Z")).getTime()) / 864e5) : null;
		const healthStatus = getStatusFromDays(daysSince ?? 999).status;
		if (healthStatus === "active") activeCount++;
		else if (healthStatus === "cooling") coolingCount++;
		else dormantCount++;
		customerStats[c.id] = {
			total,
			won,
			lost,
			active,
			winRate: won + lost > 0 ? Math.round(won / (won + lost) * 100) : 0,
			totalValue,
			wonValue,
			pipelineValue,
			lastRfqDate: lastRfqDateStr,
			daysSince,
			healthStatus
		};
	}
	function formatDate(d) {
		if (!d) return "—";
		return (/* @__PURE__ */ new Date(d.slice(0, 10) + "T00:00:00Z")).toLocaleDateString("en-IN", {
			day: "2-digit",
			month: "short",
			year: "numeric"
		});
	}
	function statusBadge(status) {
		return {
			new: "bg-blue-500/10 text-blue-400",
			reviewing: "bg-purple-500/10 text-purple-400",
			costing: "bg-amber-500/10 text-amber-400",
			quoted: "bg-cyan-500/10 text-cyan-400",
			won: "bg-success/10 text-success",
			lost: "bg-danger/10 text-danger"
		}[status] || "bg-gray-500/10 text-gray-400";
	}
	let allRevenue = 0, allPipeline = 0;
	let activeRevenue = 0, activePipeline = 0;
	let coolingRevenue = 0, coolingPipeline = 0;
	let dormantRevenue = 0, dormantPipeline = 0;
	for (const c of customers.results) {
		const s = customerStats[c.id];
		if (!s) continue;
		allRevenue += s.wonValue;
		allPipeline += s.pipelineValue;
		if (s.healthStatus === "active") {
			activeRevenue += s.wonValue;
			activePipeline += s.pipelineValue;
		} else if (s.healthStatus === "cooling") {
			coolingRevenue += s.wonValue;
			coolingPipeline += s.pipelineValue;
		} else {
			dormantRevenue += s.wonValue;
			dormantPipeline += s.pipelineValue;
		}
	}
	function fmtCr(v) {
		return formatCompactCurrency(v, defaultCurrency).compact;
	}
	return renderTemplate`${renderComponent($$result, "WorkspaceLayout", $$WorkspaceLayout, {
		"title": "Customers",
		"user": user
	}, { "default": ($$result) => renderTemplate`${maybeRenderHead($$result)}<div class="space-y-6"><div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"><div><h1 class="heading-1-workspace">Customers</h1><p class="text-text-muted text-sm mt-1">${customers.results.length} customer${customers.results.length !== 1 ? "s" : ""}</p></div><div class="flex items-center gap-2"><button type="button" id="compareBtn" class="inline-flex items-center gap-2 px-4 py-2.5 border border-border hover:bg-surface-elevated rounded-lg text-sm font-medium transition-colors"><svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"></path></svg>Compare</button><button type="button" id="newCustomerBtn" class="inline-flex items-center gap-2 px-4 py-2.5 bg-primary hover:bg-primary-hover text-white rounded-lg text-sm font-medium transition-colors"><svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M12 5v14M5 12h14"></path></svg>New Customer</button></div></div><!-- Filters --><div class="flex flex-wrap gap-2"><div class="relative group/tip"><button type="button" data-filter="all" class="filter-btn inline-flex items-center gap-2 px-4 py-2 bg-primary/10 border border-primary/30 rounded-lg text-sm font-medium text-primary">All: ${customers.results.length}<svg class="w-3.5 h-3.5 opacity-50 tip-icon" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"></circle><path d="M12 16v-4m0-4h.01"></path></svg></button><div class="status-tooltip invisible opacity-0 group-hover/tip:visible group-hover/tip:opacity-100 transition-opacity absolute top-full left-0 mt-2 z-50 w-64 bg-surface-card border border-border rounded-xl p-4 shadow-xl text-xs"><p class="font-semibold text-sm mb-2">All Customers</p><p class="text-text-muted mb-3">Includes all customers regardless of activity status.</p><div class="space-y-1.5 border-t border-border pt-2"><div class="flex justify-between"><span class="text-text-muted">Customers</span><span class="font-medium">${customers.results.length}</span></div><div class="flex justify-between"><span class="text-text-muted">Revenue</span><span class="font-medium">${fmtCr(allRevenue)}</span></div><div class="flex justify-between"><span class="text-text-muted">Pipeline</span><span class="font-medium">${fmtCr(allPipeline)}</span></div></div></div></div><div class="relative group/tip"><button type="button" data-filter="active" class="filter-btn inline-flex items-center gap-2 px-4 py-2 bg-success/10 border border-success/20 rounded-lg text-sm font-medium hover:border-success/50 transition-colors"><span class="w-2 h-2 rounded-full bg-success"></span>Active: ${activeCount}<svg class="w-3.5 h-3.5 opacity-50 tip-icon" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"></circle><path d="M12 16v-4m0-4h.01"></path></svg></button><div class="status-tooltip invisible opacity-0 group-hover/tip:visible group-hover/tip:opacity-100 transition-opacity absolute top-full left-0 mt-2 z-50 w-64 bg-surface-card border border-border rounded-xl p-4 shadow-xl text-xs"><p class="font-semibold text-sm mb-2 text-success">Active Customers</p><p class="text-text-muted mb-3">Customer has submitted at least one RFQ within the last 90 days.</p><div class="space-y-1.5 border-t border-border pt-2"><div class="flex justify-between"><span class="text-text-muted">Customers</span><span class="font-medium">${activeCount}</span></div><div class="flex justify-between"><span class="text-text-muted">Revenue</span><span class="font-medium">${fmtCr(activeRevenue)}</span></div><div class="flex justify-between"><span class="text-text-muted">Pipeline</span><span class="font-medium">${fmtCr(activePipeline)}</span></div></div></div></div><div class="relative group/tip"><button type="button" data-filter="cooling" class="filter-btn inline-flex items-center gap-2 px-4 py-2 bg-warning/10 border border-warning/20 rounded-lg text-sm font-medium hover:border-warning/50 transition-colors"><span class="w-2 h-2 rounded-full bg-warning"></span>Cooling: ${coolingCount}<svg class="w-3.5 h-3.5 opacity-50 tip-icon" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"></circle><path d="M12 16v-4m0-4h.01"></path></svg></button><div class="status-tooltip invisible opacity-0 group-hover/tip:visible group-hover/tip:opacity-100 transition-opacity absolute top-full left-0 mt-2 z-50 w-64 bg-surface-card border border-border rounded-xl p-4 shadow-xl text-xs"><p class="font-semibold text-sm mb-2 text-warning">Cooling Customers</p><p class="text-text-muted mb-1">No RFQ received for 90–180 days.</p><p class="text-text-muted mb-1">Customer engagement declining.</p><p class="text-text-muted mb-1">Business development recommended.</p><div class="space-y-1.5 border-t border-border pt-2"><div class="flex justify-between"><span class="text-text-muted">Customers</span><span class="font-medium">${coolingCount}</span></div><div class="flex justify-between"><span class="text-text-muted">Revenue</span><span class="font-medium">${fmtCr(coolingRevenue)}</span></div><div class="flex justify-between"><span class="text-text-muted">Pipeline</span><span class="font-medium">${fmtCr(coolingPipeline)}</span></div><div class="flex justify-between"><span class="text-text-muted">Revenue At Risk</span><span class="font-medium text-warning">${fmtCr(coolingRevenue + coolingPipeline)}</span></div></div></div></div><div class="relative group/tip"><button type="button" data-filter="dormant" class="filter-btn inline-flex items-center gap-2 px-4 py-2 bg-danger/10 border border-danger/20 rounded-lg text-sm font-medium hover:border-danger/50 transition-colors"><span class="w-2 h-2 rounded-full bg-danger"></span>Dormant: ${dormantCount}<svg class="w-3.5 h-3.5 opacity-50 tip-icon" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"></circle><path d="M12 16v-4m0-4h.01"></path></svg></button><div class="status-tooltip invisible opacity-0 group-hover/tip:visible group-hover/tip:opacity-100 transition-opacity absolute top-full left-0 mt-2 z-50 w-64 bg-surface-card border border-border rounded-xl p-4 shadow-xl text-xs"><p class="font-semibold text-sm mb-2 text-danger">Dormant Customers</p><p class="text-text-muted mb-1">No RFQ received for more than 180 days.</p><p class="text-text-muted mb-1">High risk customer.</p><p class="text-text-muted mb-3">Immediate re-engagement recommended.</p><div class="space-y-1.5 border-t border-border pt-2"><div class="flex justify-between"><span class="text-text-muted">Customers</span><span class="font-medium">${dormantCount}</span></div><div class="flex justify-between"><span class="text-text-muted">Revenue</span><span class="font-medium">${fmtCr(dormantRevenue)}</span></div><div class="flex justify-between"><span class="text-text-muted">Revenue At Risk</span><span class="font-medium text-danger">${fmtCr(dormantRevenue + dormantPipeline)}</span></div><p class="text-text-muted pt-1">No RFQ received for 180+ days.</p></div></div></div></div><!-- New Customer Form --><div id="newCustomerForm" class="hidden bg-surface-card border border-border rounded-xl p-6"><h2 class="heading-2-workspace mb-4">Add Customer</h2><form method="POST" class="space-y-4"><input type="hidden" name="action" value="create"><div class="grid sm:grid-cols-2 gap-4"><div><label class="block text-sm font-medium mb-1.5">Company Name *</label><input type="text" name="company_name" required class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"></div><div><label class="block text-sm font-medium mb-1.5">Contact Person</label><input type="text" name="contact_person" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"></div><div><label class="block text-sm font-medium mb-1.5">Email</label><input type="email" name="email" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"></div><div><label class="block text-sm font-medium mb-1.5">Phone</label><input type="tel" name="phone" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"></div></div><div><label class="block text-sm font-medium mb-1.5">Notes</label><textarea name="notes" rows="2" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary resize-none"></textarea></div><div class="flex gap-3"><button type="submit" class="px-5 py-2.5 bg-primary hover:bg-primary-hover text-white rounded-lg text-sm font-medium">Add Customer</button><button type="button" id="cancelCustomer" class="px-5 py-2.5 border border-border rounded-lg text-sm hover:bg-surface-elevated">Cancel</button></div></form></div><!-- Search --><form method="GET" class="relative"><svg class="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"></circle><path d="M21 21l-4.35-4.35"></path></svg><input type="text" name="q"${addAttribute(search, "value")} placeholder="Search customers..." class="w-full pl-10 pr-4 py-2.5 bg-surface-card border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"></form><!-- Customer List with Inline Expandable Details -->${customers.results.length === 0 ? renderTemplate`<div class="text-center py-16 bg-surface-card border border-border rounded-xl"><p class="text-text-muted">${search ? "No customers match your search." : "No customers yet."}</p></div>` : renderTemplate`<div id="customerList" class="space-y-4">${customers.results.map((c) => {
		const stats = customerStats[c.id];
		const rfqs = customerRfqs[c.id] || [];
		const contacts = customerContacts[c.id] || [];
		const statusColor = stats.healthStatus === "active" ? "bg-success" : stats.healthStatus === "cooling" ? "bg-warning" : "bg-danger";
		const statusTextColor = stats.healthStatus === "active" ? "text-success" : stats.healthStatus === "cooling" ? "text-warning" : "text-danger";
		const statusLabel = stats.healthStatus.charAt(0).toUpperCase() + stats.healthStatus.slice(1);
		return renderTemplate`<div class="customer-item"${addAttribute(stats.healthStatus, "data-health")}><div class="customer-header group bg-surface-card border border-border rounded-xl p-4 hover:border-primary/50 hover:shadow-sm transition-all cursor-pointer"${addAttribute(c.id, "data-id")}><div class="flex items-center justify-between"><div class="flex items-center gap-3 min-w-0"><input type="checkbox"${addAttribute(c.id, "data-customer-id")}${addAttribute(c.company_name, "data-customer-name")} class="customer-checkbox hidden w-4 h-4 rounded border-border text-indigo-600 focus:ring-indigo-500 shrink-0" onclick="event.stopPropagation();"><svg class="expand-icon w-4 h-4 text-text-muted transition-transform shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M9 5l7 7-7 7"></path></svg><div class="min-w-0"><div class="flex items-center gap-2"><h3 class="card-title truncate">${c.company_name}</h3><span${addAttribute(`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium ${statusColor}/10 ${statusTextColor}`, "class")}><span${addAttribute(`w-1.5 h-1.5 rounded-full ${statusColor}`, "class")}></span>${statusLabel}</span></div><div class="flex items-center gap-3 mt-0.5 text-xs text-text-muted">${c.contact_person && renderTemplate`<span>👤 ${c.contact_person}</span>`}${c.email && renderTemplate`<span>✉️ ${c.email}</span>`}</div></div></div><div class="flex items-center gap-4 shrink-0"><div class="hidden sm:flex items-center gap-4 text-center"><div><p class="text-sm font-bold">${stats.total}</p><p class="text-xs text-text-muted">RFQs</p></div><div><p class="text-sm font-bold text-success">${stats.won}</p><p class="text-xs text-text-muted">Won</p></div><div><p class="text-sm font-bold text-danger">${stats.lost}</p><p class="text-xs text-text-muted">Lost</p></div><div><p class="text-sm font-bold">${stats.winRate}%</p><p class="text-xs text-text-muted">Win</p></div></div><form method="POST" onsubmit="event.stopPropagation(); return confirm('Delete?');" onclick="event.stopPropagation();"><input type="hidden" name="action" value="delete"><input type="hidden" name="id"${addAttribute(c.id, "value")}><button type="submit" class="p-1 text-text-muted hover:text-danger opacity-0 group-hover:opacity-100 transition-all" aria-label="Delete"><svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M6 18L18 6M6 6l12 12"></path></svg></button></form></div></div></div><div class="customer-detail hidden mt-1 bg-surface-card border border-border rounded-xl p-5 space-y-5"><div class="flex items-start justify-between"><div class="space-y-1 text-sm text-text-muted">${c.contact_person && renderTemplate`<p>👤 ${c.contact_person}</p>`}${c.email && renderTemplate`<p>✉️ ${c.email}</p>`}${c.phone && renderTemplate`<p>📞 ${c.phone}</p>`}${c.notes && renderTemplate`<p class="mt-2 pt-2 border-t border-border">${c.notes}</p>`}</div><div class="flex items-center gap-2 shrink-0">${can("rfqs", "create") && renderTemplate`<a${addAttribute(`/workspace/rfqs/new/?customer_id=${c.id}`, "href")} class="inline-flex items-center gap-1.5 px-3 py-2 bg-primary hover:bg-primary-hover text-white rounded-lg text-xs font-medium transition-colors"><svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M12 5v14M5 12h14"></path></svg>Create RFQ</a>`}<a${addAttribute(`/workspace/customers/${c.id}/`, "href")} class="px-3 py-2 border border-border rounded-lg text-xs font-medium hover:bg-surface-elevated transition-colors">View Full Profile</a></div></div><div class="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3"><div class="bg-surface-elevated border border-border rounded-lg p-3 text-center"><p class="text-sm font-bold">${stats.total}</p><p class="text-xs text-text-muted">Total RFQs</p></div><div class="bg-surface-elevated border border-border rounded-lg p-3 text-center"><p class="text-sm font-bold">${stats.active}</p><p class="text-xs text-text-muted">Active RFQs</p></div><div class="bg-surface-elevated border border-border rounded-lg p-3 text-center"><p class="text-sm font-bold text-success">${stats.won}</p><p class="text-xs text-text-muted">Won RFQs</p></div><div class="bg-surface-elevated border border-border rounded-lg p-3 text-center"><p class="text-sm font-bold text-danger">${stats.lost}</p><p class="text-xs text-text-muted">Lost RFQs</p></div><div class="bg-surface-elevated border border-border rounded-lg p-3 text-center"><p class="text-sm font-bold">${stats.winRate}%</p><p class="text-xs text-text-muted">Win Rate</p></div><div class="bg-surface-elevated border border-border rounded-lg p-3 text-center"><p class="text-sm font-bold">${formatCompactCurrency(stats.wonValue, defaultCurrency).compact}</p><p class="text-xs text-text-muted">Revenue</p></div><div class="bg-surface-elevated border border-border rounded-lg p-3 text-center"><p class="text-sm font-bold">${formatCompactCurrency(stats.pipelineValue, defaultCurrency).compact}</p><p class="text-xs text-text-muted">Pipeline</p></div><div class="bg-surface-elevated border border-border rounded-lg p-3 text-center"><p class="text-sm font-bold">${formatDate(stats.lastRfqDate)}</p><p class="text-xs text-text-muted">Last RFQ</p></div></div>${contacts.length > 0 && renderTemplate`<div><h4 class="text-sm font-semibold mb-2">Contacts</h4><div class="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">${contacts.map((ct) => renderTemplate`<div class="flex items-center gap-2 p-2 bg-surface-elevated border border-border rounded-lg text-sm"><span class="w-7 h-7 rounded-full bg-primary/10 text-primary flex items-center justify-center text-xs font-medium shrink-0">${ct.name?.charAt(0)?.toUpperCase()}</span><div class="min-w-0"><p class="font-medium text-xs truncate">${ct.name}${ct.designation ? ` · ${ct.designation}` : ""}</p><p class="text-xs text-text-muted truncate">${ct.email || ct.phone || ct.mobile || ""}</p></div></div>`)}</div></div>`}${rfqs.length > 0 ? renderTemplate`<div><h4 class="text-sm font-semibold mb-2">RFQ History</h4><div class="overflow-x-auto bg-surface-elevated border border-border rounded-lg"><table class="w-full text-sm"><thead><tr class="border-b border-border text-left text-xs text-text-muted"><th class="px-3 py-2">RFQ Number</th><th class="px-3 py-2">Part Name</th><th class="px-3 py-2">Status</th><th class="px-3 py-2 text-right">Value</th><th class="px-3 py-2">Due Date</th><th class="px-3 py-2">Owner</th></tr></thead><tbody class="divide-y divide-border">${rfqs.map((r) => renderTemplate`<tr class="hover:bg-surface-card/50"><td class="px-3 py-2"><a${addAttribute(`/workspace/rfqs/${r.id}/`, "href")} class="text-primary hover:underline font-medium">${r.rfq_number}</a></td><td class="px-3 py-2">${r.part_name || "—"}</td><td class="px-3 py-2"><span${addAttribute(`inline-flex px-2 py-0.5 rounded text-xs font-medium ${statusBadge(r.status)}`, "class")}>${(r.status || "").replace("_", " ")}</span></td><td class="px-3 py-2 text-right font-medium">${isRfqValueVisible(r.status, !!r.quote_submitted_at) && r.estimated_value ? formatCurrency(Number(r.estimated_value), r.currency_code || defaultCurrency) : "—"}</td><td class="px-3 py-2 text-text-muted">${formatDate(r.due_date)}</td><td class="px-3 py-2 text-text-muted">${OWNER_LABELS[r.status] || "—"}</td></tr>`)}</tbody></table></div></div>` : renderTemplate`<p class="text-sm text-text-muted">No RFQs yet for this customer.</p>`}</div></div>`;
	})}</div>`}</div><div id="selectionToolbar" class="hidden items-center gap-3 p-3 bg-indigo-600/10 border border-indigo-500/30 rounded-lg mt-4"><span class="text-sm text-text-muted"><span id="selectedCount">0</span> selected (select 2–10 to compare)</span><button type="button" id="clearSelectionBtn" class="ml-auto text-sm text-text-muted hover:text-text transition-colors">Clear</button></div><div id="compareBar" class="hidden fixed bottom-0 left-0 right-0 z-50 bg-surface-card border-t border-border shadow-lg px-4 py-3"><div class="max-w-screen-xl mx-auto flex items-center justify-between gap-3"><span id="compareBarText" class="text-sm font-medium truncate">2 customers selected</span><div class="flex items-center gap-2 shrink-0"><button type="button" id="compareBarCancel" class="px-3 py-2 border border-border rounded-lg text-sm font-medium hover:bg-surface-elevated transition-colors">Cancel</button><button type="button" id="compareBarGo" class="px-3 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-sm font-medium transition-colors">Compare</button></div></div></div><script>
    // Mobile tooltip support (tap info icon to toggle)
    document.querySelectorAll('.tip-icon').forEach(icon => {
      icon.addEventListener('click', (e) => {
        e.stopPropagation();
        const tip = icon.closest('.group\\\\/tip')?.querySelector('.status-tooltip');
        if (!tip) return;
        const isVisible = tip.classList.contains('!visible');
        document.querySelectorAll('.status-tooltip').forEach(t => { t.classList.remove('!visible', '!opacity-100'); });
        if (!isVisible) { tip.classList.add('!visible', '!opacity-100'); }
      });
    });
    document.addEventListener('click', (e) => {
      if (!e.target.closest('.status-tooltip') && !e.target.closest('.tip-icon')) {
        document.querySelectorAll('.status-tooltip').forEach(t => { t.classList.remove('!visible', '!opacity-100'); });
      }
    });

    // Toggle expand/collapse
    document.querySelectorAll('.customer-header').forEach(header => {
      header.addEventListener('click', (e) => {
        if (e.target.closest('form') || e.target.closest('input[type=checkbox]')) return;
        const item = header.closest('.customer-item');
        const detail = item.querySelector('.customer-detail');
        const icon = header.querySelector('.expand-icon');
        const isOpen = !detail.classList.contains('hidden');
        document.querySelectorAll('.customer-detail').forEach(d => d.classList.add('hidden'));
        document.querySelectorAll('.expand-icon').forEach(i => i.classList.remove('rotate-90'));
        document.querySelectorAll('.customer-header').forEach(h => h.classList.remove('border-primary/50', 'rounded-b-none'));
        if (!isOpen) {
          detail.classList.remove('hidden');
          icon.classList.add('rotate-90');
          header.classList.add('border-primary/50', 'rounded-b-none');
        }
      });
    });

    // Filters
    document.querySelectorAll('.filter-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const filter = btn.dataset.filter;
        document.querySelectorAll('.filter-btn').forEach(b => {
          b.classList.remove('bg-primary/10', 'border-primary/30', 'text-primary');
        });
        btn.classList.add('bg-primary/10', 'border-primary/30', 'text-primary');
        document.querySelectorAll('.customer-item').forEach(item => {
          item.style.display = (filter === 'all' || item.dataset.health === filter) ? '' : 'none';
        });
      });
    });

    // New customer form
    document.getElementById('newCustomerBtn')?.addEventListener('click', () => document.getElementById('newCustomerForm')?.classList.remove('hidden'));
    document.getElementById('cancelCustomer')?.addEventListener('click', () => document.getElementById('newCustomerForm')?.classList.add('hidden'));

    // Compare mode
    let compareMode = false;
    const selectedIds = new Set();
    const compareBtn = document.getElementById('compareBtn');
    const toolbar = document.getElementById('selectionToolbar');
    const compareBar = document.getElementById('compareBar');
    const compareBarText = document.getElementById('compareBarText');
    const countEl = document.getElementById('selectedCount');
    const checkboxes = document.querySelectorAll('.customer-checkbox');

    function updateCompareUI() {
      const n = selectedIds.size;
      if (countEl) countEl.textContent = n;
      if (compareBar) {
        if (n >= 2) { compareBar.classList.remove('hidden'); compareBar.classList.add('flex'); }
        else { compareBar.classList.add('hidden'); compareBar.classList.remove('flex'); }
      }
      if (compareBarText) compareBarText.textContent = n + ' customer' + (n !== 1 ? 's' : '') + ' selected';
    }

    function exitCompareMode() {
      compareMode = false;
      compareBtn.innerHTML = '<svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"/></svg> Compare';
      toolbar?.classList.add('hidden');
      toolbar?.classList.remove('flex');
      checkboxes.forEach(cb => { cb.checked = false; cb.classList.add('hidden'); });
      selectedIds.clear();
      updateCompareUI();
    }

    compareBtn?.addEventListener('click', () => {
      compareMode = !compareMode;
      if (compareMode) {
        compareBtn.textContent = 'Cancel';
        toolbar?.classList.remove('hidden');
        toolbar?.classList.add('flex');
        checkboxes.forEach(cb => cb.classList.remove('hidden'));
      } else {
        exitCompareMode();
      }
    });

    checkboxes.forEach(cb => {
      cb.addEventListener('change', () => {
        const id = cb.dataset.customerId;
        if (cb.checked) {
          if (selectedIds.size >= 10) { cb.checked = false; return; }
          selectedIds.add(id);
        } else { selectedIds.delete(id); }
        updateCompareUI();
      });
    });

    document.getElementById('clearSelectionBtn')?.addEventListener('click', () => {
      checkboxes.forEach(cb => { cb.checked = false; });
      selectedIds.clear();
      updateCompareUI();
    });

    document.getElementById('compareBarCancel')?.addEventListener('click', exitCompareMode);

    document.getElementById('compareBarGo')?.addEventListener('click', () => {
      if (selectedIds.size >= 2) {
        window.location.href = '/workspace/customers/compare?ids=' + Array.from(selectedIds).join(',');
      }
    });
  <\/script>` })}`;
}, "C:/Sheet Metal Calculator/src/pages/workspace/customers/index.astro", void 0);
var $$file = "C:/Sheet Metal Calculator/src/pages/workspace/customers/index.astro";
var $$url = "/workspace/customers/";
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/customers/index@_@astro
var page = () => customers_exports;
//#endregion
export { page };
