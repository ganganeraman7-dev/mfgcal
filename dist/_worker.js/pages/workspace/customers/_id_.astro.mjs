globalThis.process ??= {}; globalThis.process.env ??= {};
import { c as createAstro, a as createComponent, r as renderTemplate, f as renderComponent, m as maybeRenderHead, b as addAttribute } from '../../../chunks/astro/server_mi8S-P_H.mjs';
import { $ as $$WorkspaceLayout } from '../../../chunks/WorkspaceLayout_Bt10In9T.mjs';
import { f as formatCompactCurrency, a as formatCurrency } from '../../../chunks/currency_DDVk6Njd.mjs';
import { t as todayIST } from '../../../chunks/rfq-filters_C92YUx8L.mjs';
export { renderers } from '../../../renderers.mjs';

var __freeze = Object.freeze;
var __defProp = Object.defineProperty;
var __template = (cooked, raw) => __freeze(__defProp(cooked, "raw", { value: __freeze(cooked.slice()) }));
var _a;
const $$Astro = createAstro("https://mfgcal.com");
const prerender = false;
const $$Index = createComponent(async ($$result, $$props, $$slots) => {
  const Astro2 = $$result.createAstro($$Astro, $$props, $$slots);
  Astro2.self = $$Index;
  const user = Astro2.locals.user;
  const can = Astro2.locals.can;
  if (!can("customers", "view")) return Astro2.redirect("/workspace/403");
  const db = Astro2.locals.runtime.env.DB;
  const customerId = Astro2.params.id;
  const customer = await db.prepare("SELECT * FROM customers WHERE id = ? AND company_id = ?").bind(customerId, user.company_id).first();
  if (!customer) return Astro2.redirect("/workspace/customers");
  const settings = await db.prepare("SELECT default_currency FROM user_settings WHERE user_id = ?").bind(user.id).first();
  const defaultCurrency = settings?.default_currency || "INR";
  const today = todayIST();
  const rfqs = await db.prepare("SELECT * FROM rfqs WHERE customer_id = ? AND company_id = ? ORDER BY created_at DESC").bind(customerId, user.company_id).all();
  const allRfqs = rfqs.results || [];
  let totalRfqs = allRfqs.length, activeRfqs = 0, wonRfqs = 0, lostRfqs = 0;
  let wonValue = 0, pipelineValue = 0;
  let lastRfqDate = null;
  for (const r of allRfqs) {
    const val = Number(r.estimated_value) || 0;
    if (r.status === "won") {
      wonRfqs++;
      wonValue += val;
    } else if (r.status === "lost") {
      lostRfqs++;
    } else {
      activeRfqs++;
      pipelineValue += val;
    }
    if (!lastRfqDate || r.created_at > lastRfqDate) lastRfqDate = r.created_at;
  }
  const winRate = wonRfqs + lostRfqs > 0 ? Math.round(wonRfqs / (wonRfqs + lostRfqs) * 100) : 0;
  const lastRfqDateStr = lastRfqDate?.slice(0, 10) || null;
  const daysSinceLastRfq = lastRfqDateStr ? Math.floor(((/* @__PURE__ */ new Date(today + "T00:00:00Z")).getTime() - (/* @__PURE__ */ new Date(lastRfqDateStr + "T00:00:00Z")).getTime()) / 864e5) : null;
  let healthLabel = "New", healthColor = "bg-gray-400", healthTextColor = "text-text-muted";
  if (daysSinceLastRfq !== null) {
    if (daysSinceLastRfq <= 30) {
      healthLabel = "Active";
      healthColor = "bg-success";
      healthTextColor = "text-success";
    } else if (daysSinceLastRfq <= 90) {
      healthLabel = "Cooling";
      healthColor = "bg-warning";
      healthTextColor = "text-warning";
    } else {
      healthLabel = "Dormant";
      healthColor = "bg-danger";
      healthTextColor = "text-danger";
    }
  }
  let contacts = [];
  try {
    const cResult = await db.prepare("SELECT * FROM customer_contacts WHERE customer_id = ? AND company_id = ? ORDER BY contact_type, name").bind(customerId, user.company_id).all();
    contacts = cResult.results || [];
  } catch (_) {
  }
  let projects = [];
  try {
    const pResult = await db.prepare("SELECT p.*, (SELECT COUNT(*) FROM rfqs WHERE project_id = p.id) as rfq_count FROM projects WHERE customer_id = ? AND company_id = ? ORDER BY created_at DESC").bind(customerId, user.company_id).all();
    projects = pResult.results || [];
  } catch (_) {
  }
  let activities = [];
  try {
    const aResult = await db.prepare("SELECT * FROM activity WHERE company_id = ? AND entity_type = 'customer' AND entity_id = ? ORDER BY created_at DESC LIMIT 50").bind(user.company_id, customerId).all();
    activities = aResult.results || [];
  } catch (_) {
    try {
      const aResult = await db.prepare("SELECT * FROM activity WHERE user_id = ? AND entity_type = 'customer' AND entity_id = ? ORDER BY created_at DESC LIMIT 50").bind(user.id, customerId).all();
      activities = aResult.results || [];
    } catch (_2) {
    }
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
  function formatDate(d) {
    if (!d) return "\u2014";
    return (/* @__PURE__ */ new Date(d.slice(0, 10) + "T00:00:00Z")).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
  }
  function statusBadge(status) {
    const colors = { new: "bg-blue-500/10 text-blue-400", reviewing: "bg-purple-500/10 text-purple-400", costing: "bg-amber-500/10 text-amber-400", quoted: "bg-cyan-500/10 text-cyan-400", negotiation: "bg-orange-500/10 text-orange-400", won: "bg-success/10 text-success", lost: "bg-danger/10 text-danger", follow_up: "bg-indigo-500/10 text-indigo-400" };
    return colors[status] || "bg-gray-500/10 text-gray-400";
  }
  const yearlyMap = {};
  for (const r of allRfqs) {
    const yr = r.created_at?.slice(0, 4) || "Unknown";
    if (!yearlyMap[yr]) yearlyMap[yr] = { rfqs: 0, value: 0, won: 0, lost: 0 };
    yearlyMap[yr].rfqs++;
    yearlyMap[yr].value += Number(r.estimated_value) || 0;
    if (r.status === "won") yearlyMap[yr].won++;
    if (r.status === "lost") yearlyMap[yr].lost++;
  }
  const yearlyData = Object.entries(yearlyMap).sort(([a], [b]) => a.localeCompare(b));
  return renderTemplate(_a || (_a = __template(["", " <script>\n(function() {\n  const tabs = document.querySelectorAll('.tab-btn');\n  const panels = document.querySelectorAll('.tab-panel');\n  tabs.forEach(btn => {\n    btn.addEventListener('click', () => {\n      const target = btn.getAttribute('data-tab');\n      tabs.forEach(t => { t.classList.remove('border-primary', 'text-primary'); t.classList.add('border-transparent', 'text-text-muted'); });\n      btn.classList.add('border-primary', 'text-primary');\n      btn.classList.remove('border-transparent', 'text-text-muted');\n      panels.forEach(p => p.classList.add('hidden'));\n      document.getElementById('tab-' + target)?.classList.remove('hidden');\n    });\n  });\n})();\n<\/script>"])), renderComponent($$result, "WorkspaceLayout", $$WorkspaceLayout, { "title": customer.company_name, "user": user }, { "default": async ($$result2) => renderTemplate` ${maybeRenderHead()}<div class="space-y-6"> <!-- Back Link --> <a href="/workspace/customers" class="inline-flex items-center gap-1.5 text-sm text-text-muted hover:text-primary transition-colors"> <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M15 19l-7-7 7-7"></path></svg>
Back to Customers
</a> <!-- Customer Header --> <div class="bg-surface-card border border-border rounded-xl p-6"> <div class="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4"> <div> <div class="flex items-center gap-3 mb-2"> <h1 class="text-xl font-bold">${customer.company_name}</h1> <span${addAttribute(`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium ${healthColor}/10 ${healthTextColor}`, "class")}> <span${addAttribute(`w-2 h-2 rounded-full ${healthColor}`, "class")}></span> ${healthLabel} </span> </div> <div class="space-y-1 text-sm text-text-muted"> ${customer.contact_person && renderTemplate`<p>👤 ${customer.contact_person}</p>`} ${customer.email && renderTemplate`<p>✉️ ${customer.email}</p>`} ${customer.phone && renderTemplate`<p>📞 ${customer.phone}</p>`} </div> </div> <a${addAttribute(`/workspace/rfqs/new?customer_id=${customer.id}`, "href")} class="inline-flex items-center gap-1.5 px-3.5 py-2 bg-primary hover:bg-primary-hover text-white rounded-lg text-sm font-medium transition-colors"> <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M12 5v14M5 12h14"></path></svg>
Create RFQ
</a> </div> </div> <!-- Tabs Navigation --> <div class="border-b border-border"> <nav class="flex gap-1 overflow-x-auto" role="tablist"> ${["Overview", "RFQs", "Contacts", "Projects", "Timeline", "Analytics"].map((tab, i) => renderTemplate`<button type="button" role="tab"${addAttribute(tab.toLowerCase(), "data-tab")}${addAttribute(`tab-btn px-4 py-2.5 text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${i === 0 ? "border-primary text-primary" : "border-transparent text-text-muted hover:text-text hover:border-border"}`, "class")}> ${tab} </button>`)} </nav> </div> <!-- Tab: Overview --> <div id="tab-overview" class="tab-panel space-y-6"> <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3"> <div class="bg-surface-card border border-border rounded-lg p-3 text-center"> <p class="text-lg font-bold">${totalRfqs}</p><p class="text-xs text-text-muted">Total RFQs</p> </div> <div class="bg-surface-card border border-border rounded-lg p-3 text-center"> <p class="text-lg font-bold">${activeRfqs}</p><p class="text-xs text-text-muted">Active RFQs</p> </div> <div class="bg-surface-card border border-border rounded-lg p-3 text-center"> <p class="text-lg font-bold text-success">${wonRfqs}</p><p class="text-xs text-text-muted">Won RFQs</p> </div> <div class="bg-surface-card border border-border rounded-lg p-3 text-center"> <p class="text-lg font-bold text-danger">${lostRfqs}</p><p class="text-xs text-text-muted">Lost RFQs</p> </div> <div class="bg-surface-card border border-border rounded-lg p-3 text-center"> <p class="text-lg font-bold">${winRate}%</p><p class="text-xs text-text-muted">Win Rate</p> </div> </div> <div class="grid grid-cols-2 sm:grid-cols-3 gap-3"> <div class="bg-surface-card border border-border rounded-lg p-3 text-center"> <p class="text-sm font-bold"${addAttribute(formatCompactCurrency(wonValue, defaultCurrency).full, "title")}>${formatCompactCurrency(wonValue, defaultCurrency).compact}</p> <p class="text-xs text-text-muted">Total Revenue</p> </div> <div class="bg-surface-card border border-border rounded-lg p-3 text-center"> <p class="text-sm font-bold"${addAttribute(formatCompactCurrency(pipelineValue, defaultCurrency).full, "title")}>${formatCompactCurrency(pipelineValue, defaultCurrency).compact}</p> <p class="text-xs text-text-muted">Pipeline Value</p> </div> <div class="bg-surface-card border border-border rounded-lg p-3 text-center"> <p class="text-sm font-bold">${lastRfqDateStr ? formatDate(lastRfqDateStr) : "\u2014"}</p> <p class="text-xs text-text-muted">Last RFQ Date</p> </div> </div> ${customer.notes && renderTemplate`<div class="bg-surface-card border border-border rounded-lg p-4"> <p class="text-xs text-text-muted mb-1">Notes</p> <p class="text-sm">${customer.notes}</p> </div>`} </div> <!-- Tab: RFQs --> <div id="tab-rfqs" class="tab-panel hidden"> ${allRfqs.length === 0 ? renderTemplate`<div class="text-center py-12 bg-surface-card border border-border rounded-xl"> <p class="text-text-muted">No RFQs yet for this customer.</p> </div>` : renderTemplate`<div class="bg-surface-card border border-border rounded-xl p-5 overflow-x-auto"> <table class="w-full text-sm"> <thead> <tr class="border-b border-border text-left text-xs text-text-muted"> <th class="pb-2 pr-3">RFQ Number</th> <th class="pb-2 pr-3">Part Name</th> <th class="pb-2 pr-3">Status</th> <th class="pb-2 pr-3 text-right">Value</th> <th class="pb-2 pr-3">Due Date</th> <th class="pb-2">Owner</th> </tr> </thead> <tbody class="divide-y divide-border"> ${allRfqs.map((r) => renderTemplate`<tr class="hover:bg-surface-elevated/50"> <td class="py-2.5 pr-3"><a${addAttribute(`/workspace/rfqs/${r.id}`, "href")} class="text-primary hover:underline font-medium">${r.rfq_number}</a></td> <td class="py-2.5 pr-3">${r.part_name || "\u2014"}</td> <td class="py-2.5 pr-3"><span${addAttribute(`inline-flex px-2 py-0.5 rounded text-xs font-medium ${statusBadge(r.status)}`, "class")}>${(r.status || "").replace("_", " ")}</span></td> <td class="py-2.5 pr-3 text-right font-medium">${r.estimated_value ? formatCurrency(r.estimated_value, r.currency_code || defaultCurrency) : "\u2014"}</td> <td class="py-2.5 pr-3 text-text-muted">${formatDate(r.due_date)}</td> <td class="py-2.5 text-text-muted">${OWNER_LABELS[r.status] || "\u2014"}</td> </tr>`)} </tbody> </table> </div>`} </div> <!-- Tab: Contacts --> <div id="tab-contacts" class="tab-panel hidden"> ${contacts.length === 0 ? renderTemplate`<div class="text-center py-12 bg-surface-card border border-border rounded-xl"> <p class="text-text-muted">No contacts added for this customer.</p> ${customer.contact_person && renderTemplate`<div class="mt-4 inline-block bg-surface-elevated border border-border rounded-lg p-4 text-left"> <p class="text-sm font-medium">${customer.contact_person}</p> ${customer.email && renderTemplate`<p class="text-xs text-text-muted mt-1">✉️ ${customer.email}</p>`} ${customer.phone && renderTemplate`<p class="text-xs text-text-muted">📞 ${customer.phone}</p>`} <p class="text-xs text-primary mt-1">Primary Contact</p> </div>`} </div>` : renderTemplate`<div class="grid sm:grid-cols-2 lg:grid-cols-3 gap-4"> ${contacts.map((c) => renderTemplate`<div class="bg-surface-card border border-border rounded-xl p-4"> <div class="flex items-center gap-2 mb-2"> <span class="w-8 h-8 rounded-full bg-primary/10 text-primary flex items-center justify-center text-sm font-medium">${c.name?.charAt(0)?.toUpperCase()}</span> <div> <p class="text-sm font-medium">${c.name}</p> ${c.designation && renderTemplate`<p class="text-xs text-text-muted">${c.designation}</p>`} </div> </div> <div class="space-y-1 text-xs text-text-muted mt-3"> ${c.email && renderTemplate`<p>✉️ ${c.email}</p>`} ${c.phone && renderTemplate`<p>📞 ${c.phone}</p>`} ${c.mobile && renderTemplate`<p>📱 ${c.mobile}</p>`} ${c.department && renderTemplate`<p>🏢 ${c.department}</p>`} </div> <span${addAttribute(`inline-flex mt-3 px-2 py-0.5 rounded text-xs font-medium ${c.contact_type === "primary" ? "bg-primary/10 text-primary" : "bg-gray-500/10 text-gray-400"}`, "class")}>${c.contact_type}</span> </div>`)} </div>`} </div> <!-- Tab: Projects --> <div id="tab-projects" class="tab-panel hidden"> ${projects.length === 0 ? renderTemplate`<div class="text-center py-12 bg-surface-card border border-border rounded-xl"> <p class="text-text-muted">No projects for this customer.</p> </div>` : renderTemplate`<div class="space-y-3"> ${projects.map((p) => renderTemplate`<a${addAttribute(`/workspace/projects/${p.id}`, "href")} class="flex items-center justify-between p-4 bg-surface-card border border-border rounded-xl hover:border-primary/50 transition-colors"> <div> <p class="font-medium text-sm">${p.name}</p> <p class="text-xs text-text-muted mt-0.5">Created ${formatDate(p.created_at)}</p> </div> <div class="flex items-center gap-3"> <span${addAttribute(`inline-flex px-2 py-0.5 rounded text-xs font-medium ${p.status === "active" ? "bg-success/10 text-success" : "bg-gray-500/10 text-gray-400"}`, "class")}>${p.status}</span> <span class="text-xs text-text-muted">${p.rfq_count || 0} RFQs</span> </div> </a>`)} </div>`} </div> <!-- Tab: Timeline --> <div id="tab-timeline" class="tab-panel hidden"> ${activities.length === 0 ? renderTemplate`<div class="text-center py-12 bg-surface-card border border-border rounded-xl"> <p class="text-text-muted">No activity recorded yet.</p> </div>` : renderTemplate`<div class="bg-surface-card border border-border rounded-xl p-5"> <div class="space-y-4"> ${activities.map((a) => renderTemplate`<div class="flex items-start gap-3 text-sm"> <div class="w-2 h-2 mt-1.5 rounded-full bg-primary/50 shrink-0"></div> <div class="flex-1 min-w-0"> <p class="text-text">${a.description}</p> <p class="text-xs text-text-muted mt-0.5">${formatDate(a.created_at)}</p> </div> </div>`)} </div> </div>`} </div> <!-- Tab: Analytics --> <div id="tab-analytics" class="tab-panel hidden"> ${totalRfqs === 0 ? renderTemplate`<div class="text-center py-12 bg-surface-card border border-border rounded-xl"> <p class="text-text-muted">Not enough data for analytics.</p> </div>` : renderTemplate`<div class="space-y-6"> <!-- RFQs by Year --> <div class="bg-surface-card border border-border rounded-xl p-5"> <h3 class="text-sm font-semibold mb-4">RFQs by Year</h3> <div class="space-y-2"> ${yearlyData.map(([yr, d]) => renderTemplate`<div class="flex items-center gap-3"> <span class="text-xs text-text-muted w-10">${yr}</span> <div class="flex-1 bg-surface-elevated rounded-full h-5 overflow-hidden"> <div class="bg-primary h-full rounded-full flex items-center justify-end pr-2"${addAttribute(`width:${Math.max(8, d.rfqs / Math.max(...yearlyData.map(([, v]) => v.rfqs)) * 100)}%`, "style")}> <span class="text-[10px] text-white font-medium">${d.rfqs}</span> </div> </div> </div>`)} </div> </div> <!-- Revenue by Year --> <div class="bg-surface-card border border-border rounded-xl p-5"> <h3 class="text-sm font-semibold mb-4">Revenue by Year</h3> <div class="space-y-2"> ${yearlyData.map(([yr, d]) => {
    const wonVal = allRfqs.filter((r) => r.created_at?.startsWith(yr) && r.status === "won").reduce((s, r) => s + (Number(r.estimated_value) || 0), 0);
    return renderTemplate`<div class="flex items-center gap-3"> <span class="text-xs text-text-muted w-10">${yr}</span> <div class="flex-1 bg-surface-elevated rounded-full h-5 overflow-hidden"> <div class="bg-success h-full rounded-full flex items-center justify-end pr-2"${addAttribute(`width:${wonVal > 0 ? Math.max(8, wonVal / Math.max(...yearlyData.map(([y]) => allRfqs.filter((r) => r.created_at?.startsWith(y) && r.status === "won").reduce((s, r) => s + (Number(r.estimated_value) || 0), 0)), 1) * 100) : 8}%`, "style")}> <span class="text-[10px] text-white font-medium">${formatCompactCurrency(wonVal, defaultCurrency).compact}</span> </div> </div> </div>`;
  })} </div> </div> <!-- Win Rate Trend --> <div class="bg-surface-card border border-border rounded-xl p-5"> <h3 class="text-sm font-semibold mb-4">Win Rate Trend</h3> <div class="grid grid-cols-2 sm:grid-cols-4 gap-3"> ${yearlyData.map(([yr, d]) => {
    const wr = d.won + d.lost > 0 ? Math.round(d.won / (d.won + d.lost) * 100) : 0;
    return renderTemplate`<div class="bg-surface-elevated rounded-lg p-3 text-center"> <p class="text-lg font-bold">${wr}%</p> <p class="text-xs text-text-muted">${yr}</p> </div>`;
  })} </div> </div> <!-- Average RFQ Value --> <div class="bg-surface-card border border-border rounded-xl p-5"> <h3 class="text-sm font-semibold mb-4">Average RFQ Value</h3> <div class="grid grid-cols-2 sm:grid-cols-4 gap-3"> ${yearlyData.map(([yr, d]) => renderTemplate`<div class="bg-surface-elevated rounded-lg p-3 text-center"> <p class="text-sm font-bold">${d.rfqs > 0 ? formatCompactCurrency(Math.round(d.value / d.rfqs), defaultCurrency).compact : "\u2014"}</p> <p class="text-xs text-text-muted">${yr}</p> </div>`)} </div> </div> </div>`} </div> </div> ` }));
}, "C:/Sheet Metal Calculator/src/pages/workspace/customers/[id]/index.astro", void 0);

const $$file = "C:/Sheet Metal Calculator/src/pages/workspace/customers/[id]/index.astro";
const $$url = "/workspace/customers/[id]/";

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  default: $$Index,
  file: $$file,
  prerender,
  url: $$url
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
