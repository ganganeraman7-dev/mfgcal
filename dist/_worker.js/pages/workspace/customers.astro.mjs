globalThis.process ??= {}; globalThis.process.env ??= {};
import { c as createAstro, a as createComponent, f as renderComponent, r as renderTemplate, b as addAttribute, m as maybeRenderHead } from '../../chunks/astro/server_mi8S-P_H.mjs';
import { $ as $$WorkspaceLayout } from '../../chunks/WorkspaceLayout_Bt10In9T.mjs';
import { f as formatCompactCurrency } from '../../chunks/currency_DDVk6Njd.mjs';
import { t as todayIST } from '../../chunks/rfq-filters_C92YUx8L.mjs';
import { l as logAudit, g as getClientIp } from '../../chunks/audit_Da4RSEQ0.mjs';
export { renderers } from '../../renderers.mjs';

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
  const settings = await db.prepare("SELECT default_currency FROM user_settings WHERE user_id = ?").bind(user.id).first();
  const defaultCurrency = settings?.default_currency || "INR";
  const search = Astro2.url.searchParams.get("q") || "";
  if (Astro2.request.method === "POST") {
    const form = await Astro2.request.formData();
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
        await db.prepare("INSERT INTO activity (id, user_id, type, entity_type, entity_id, description) VALUES (?, ?, 'created', 'customer', ?, ?)").bind(crypto.randomUUID(), user.id, id, `Added customer "${company_name}"`).run();
        await logAudit(db, { userId: user.id, userEmail: user.email, action: "customer.created", entityType: "customer", entityId: id, newValue: { company_name }, ipAddress: getClientIp(Astro2.request) });
      }
      return Astro2.redirect("/workspace/customers");
    }
    if (action === "delete") {
      const id = form.get("id")?.toString();
      if (id) {
        await db.prepare("DELETE FROM customers WHERE id = ? AND company_id = ?").bind(id, user.company_id).run();
        await logAudit(db, { userId: user.id, userEmail: user.email, action: "customer.deleted", entityType: "customer", entityId: id, ipAddress: getClientIp(Astro2.request) });
      }
      return Astro2.redirect("/workspace/customers");
    }
  }
  let customers;
  if (search) {
    customers = await db.prepare("SELECT * FROM customers WHERE company_id = ? AND (company_name LIKE ? OR contact_person LIKE ?) ORDER BY company_name").bind(user.company_id, `%${search}%`, `%${search}%`).all();
  } else {
    customers = await db.prepare("SELECT * FROM customers WHERE company_id = ? ORDER BY company_name").bind(user.company_id).all();
  }
  const today = todayIST();
  const customerStats = {};
  let activeCount = 0, coolingCount = 0, dormantCount = 0;
  for (const c of customers.results) {
    const stats = await db.prepare("SELECT status, COUNT(*) as c, SUM(estimated_value) as v FROM rfqs WHERE customer_id = ? AND company_id = ? GROUP BY status").bind(c.id, user.company_id).all();
    const lastRfq = await db.prepare("SELECT created_at FROM rfqs WHERE customer_id = ? AND company_id = ? ORDER BY created_at DESC LIMIT 1").bind(c.id, user.company_id).first();
    let total = 0, won = 0, lost = 0, totalValue = 0;
    stats.results.forEach((s) => {
      total += s.c;
      if (s.status === "won") won = s.c;
      if (s.status === "lost") lost = s.c;
      totalValue += s.v || 0;
    });
    const lastRfqDate = lastRfq?.created_at?.slice(0, 10) || null;
    let daysSince = lastRfqDate ? Math.floor(((/* @__PURE__ */ new Date(today + "T00:00:00Z")).getTime() - (/* @__PURE__ */ new Date(lastRfqDate + "T00:00:00Z")).getTime()) / 864e5) : null;
    let healthStatus = "dormant";
    if (daysSince !== null && daysSince <= 30) {
      healthStatus = "active";
      activeCount++;
    } else if (daysSince !== null && daysSince <= 90) {
      healthStatus = "cooling";
      coolingCount++;
    } else {
      dormantCount++;
    }
    customerStats[c.id] = { total, won, lost, winRate: won + lost > 0 ? Math.round(won / (won + lost) * 100) : 0, totalValue, lastRfqDate, daysSince, healthStatus };
  }
  return renderTemplate`${renderComponent($$result, "WorkspaceLayout", $$WorkspaceLayout, { "title": "Customers", "user": user }, { "default": async ($$result2) => renderTemplate(_a || (_a = __template([" ", '<div class="space-y-6"> <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"> <div> <h1 class="heading-1-workspace">Customers</h1> <p class="text-text-muted text-sm mt-1">', " customer", '</p> </div> <div class="flex items-center gap-3"> <button type="button" id="toggleSelectBtn" class="inline-flex items-center gap-2 px-4 py-2.5 border border-border hover:bg-surface-elevated rounded-lg text-sm font-medium transition-colors"> <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"></path></svg>\nSelect\n</button> <button type="button" id="newCustomerBtn" class="inline-flex items-center gap-2 px-4 py-2.5 bg-primary hover:bg-primary-hover text-white rounded-lg text-sm font-medium transition-colors"> <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M12 5v14M5 12h14"></path></svg>\nNew Customer\n</button> </div> </div> <!-- Selection toolbar (hidden until select mode) --> <div id="selectionToolbar" class="hidden flex items-center gap-3 p-3 bg-indigo-600/10 border border-indigo-500/30 rounded-lg"> <label class="inline-flex items-center gap-2 cursor-pointer text-sm"> <input type="checkbox" id="selectAllCheckbox" class="w-4 h-4 rounded border-border text-indigo-600 focus:ring-indigo-500">\nSelect All Visible\n</label> <button type="button" id="clearSelectionBtn" class="text-sm text-text-muted hover:text-text transition-colors">Clear</button> <span class="ml-auto text-xs text-text-muted"><span id="selectedInfo">0</span> of ', " selected (min 2, max 10)</span> </div> <!-- Health Summary Bar --> ", ' <!-- New Customer Form (hidden by default) --> <div id="newCustomerForm" class="hidden bg-surface-card border border-border rounded-xl p-6"> <h2 class="heading-2-workspace mb-4">Add Customer</h2> <form method="POST" class="space-y-4"> <input type="hidden" name="action" value="create"> <div class="grid sm:grid-cols-2 gap-4"> <div> <label for="company_name" class="block text-sm font-medium mb-1.5">Company Name *</label> <input type="text" id="company_name" name="company_name" required class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors"> </div> <div> <label for="contact_person" class="block text-sm font-medium mb-1.5">Contact Person</label> <input type="text" id="contact_person" name="contact_person" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors"> </div> <div> <label for="email" class="block text-sm font-medium mb-1.5">Email</label> <input type="email" id="email" name="email" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors"> </div> <div> <label for="phone" class="block text-sm font-medium mb-1.5">Phone</label> <input type="tel" id="phone" name="phone" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors"> </div> </div> <div> <label for="notes" class="block text-sm font-medium mb-1.5">Notes</label> <textarea id="notes" name="notes" rows="2" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors resize-none"></textarea> </div> <div class="flex gap-3"> <button type="submit" class="px-5 py-2.5 bg-primary hover:bg-primary-hover text-white rounded-lg text-sm font-medium transition-colors">Add Customer</button> <button type="button" id="cancelCustomer" class="px-5 py-2.5 border border-border rounded-lg text-sm hover:bg-surface-elevated transition-colors">Cancel</button> </div> </form> </div> <!-- Search --> <form method="GET" class="relative"> <svg class="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"></circle><path d="M21 21l-4.35-4.35"></path></svg> <input type="text" name="q"', ' placeholder="Search customers..." class="w-full pl-10 pr-4 py-2.5 bg-surface-card border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors"> </form> <!-- Customer List --> ', ` </div>  <div id="compareBar" class="hidden fixed bottom-0 left-0 right-0 z-50 bg-surface-card border-t border-border shadow-lg px-4 py-3"> <div class="max-w-screen-xl mx-auto flex items-center justify-between gap-3"> <span id="compareBarText" class="text-sm font-medium text-text truncate">2 customers selected</span> <div class="flex items-center gap-2 shrink-0"> <button type="button" id="compareBarCancel" class="px-3 py-2 border border-border rounded-lg text-sm font-medium hover:bg-surface-elevated transition-colors" style="white-space:nowrap">Cancel</button> <button type="button" id="compareBarGo" class="px-3 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-sm font-medium transition-colors" style="white-space:nowrap">Compare</button> </div> </div> </div> <script>
    document.getElementById('newCustomerBtn')?.addEventListener('click', () => {
      document.getElementById('newCustomerForm')?.classList.remove('hidden');
    });
    document.getElementById('cancelCustomer')?.addEventListener('click', () => {
      document.getElementById('newCustomerForm')?.classList.add('hidden');
    });

    // Compare Customers multi-select logic
    let selectMode = false;
    const selectedIds = new Set();
    const toggleBtn = document.getElementById('toggleSelectBtn');
    const toolbar = document.getElementById('selectionToolbar');
    const compareBar = document.getElementById('compareBar');
    const compareBarText = document.getElementById('compareBarText');
    const compareBarCancel = document.getElementById('compareBarCancel');
    const compareBarGo = document.getElementById('compareBarGo');
    const infoEl = document.getElementById('selectedInfo');
    const selectAllCb = document.getElementById('selectAllCheckbox');
    const clearBtn = document.getElementById('clearSelectionBtn');
    const checkboxes = document.querySelectorAll('.customer-checkbox');

    function updateUI() {
      const n = selectedIds.size;
      if (infoEl) infoEl.textContent = n;
      if (compareBar) {
        if (n >= 2) { compareBar.classList.remove('hidden'); compareBar.classList.add('flex'); }
        else { compareBar.classList.add('hidden'); compareBar.classList.remove('flex'); }
      }
      if (compareBarText) compareBarText.textContent = n + ' customer' + (n !== 1 ? 's' : '') + ' selected';
      if (selectAllCb) selectAllCb.checked = checkboxes.length > 0 && selectedIds.size === checkboxes.length;
    }

    toggleBtn?.addEventListener('click', () => {
      selectMode = !selectMode;
      if (selectMode) {
        toolbar?.classList.remove('hidden');
        toolbar?.classList.add('flex');
        toggleBtn.textContent = 'Cancel';
        checkboxes.forEach(cb => { cb.classList.remove('hidden'); cb.closest('.group')?.classList.add('pl-9'); });
      } else {
        toolbar?.classList.add('hidden');
        toolbar?.classList.remove('flex');
        toggleBtn.innerHTML = '<svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"/></svg> Select';
        checkboxes.forEach(cb => { cb.checked = false; cb.classList.add('hidden'); cb.closest('.group')?.classList.remove('pl-9'); });
        selectedIds.clear();
        updateUI();
      }
    });

    checkboxes.forEach(cb => {
      cb.addEventListener('change', (e) => {
        const id = cb.dataset.customerId;
        if (cb.checked) {
          if (selectedIds.size >= 10) { cb.checked = false; return; }
          selectedIds.add(id);
        } else { selectedIds.delete(id); }
        updateUI();
      });
      cb.addEventListener('click', e => e.stopPropagation());
    });

    selectAllCb?.addEventListener('change', () => {
      if (selectAllCb.checked) {
        checkboxes.forEach(cb => { if (selectedIds.size < 10) { cb.checked = true; selectedIds.add(cb.dataset.customerId); } });
      } else {
        checkboxes.forEach(cb => { cb.checked = false; });
        selectedIds.clear();
      }
      updateUI();
    });

    clearBtn?.addEventListener('click', () => {
      checkboxes.forEach(cb => { cb.checked = false; });
      selectedIds.clear();
      updateUI();
    });

    compareBarCancel?.addEventListener('click', () => {
      checkboxes.forEach(cb => { cb.checked = false; });
      selectedIds.clear();
      updateUI();
    });

    compareBarGo?.addEventListener('click', () => {
      if (selectedIds.size >= 2) {
        window.location.href = '/workspace/customers/compare?ids=' + Array.from(selectedIds).join(',');
      }
    });
  <\/script> `])), maybeRenderHead(), customers.results.length, customers.results.length !== 1 ? "s" : "", customers.results.length, customers.results.length > 0 && renderTemplate`<div class="flex flex-wrap gap-3"> <div class="group relative inline-flex items-center gap-2 px-4 py-2.5 bg-success/10 border border-success/20 rounded-lg"> <span class="w-2.5 h-2.5 rounded-full bg-success"></span> <span class="text-sm font-medium">Active: ${activeCount}</span> <div class="invisible group-hover:visible absolute bottom-full left-0 mb-2 w-56 p-3 bg-surface-elevated border border-border rounded-lg shadow-lg text-xs z-10"> <p class="font-medium mb-1">Active Customers</p> <p class="text-text-muted">Customer is actively sending RFQs. Received at least one RFQ within the last 30 days.</p> </div> </div> <div class="group relative inline-flex items-center gap-2 px-4 py-2.5 bg-warning/10 border border-warning/20 rounded-lg"> <span class="w-2.5 h-2.5 rounded-full bg-warning"></span> <span class="text-sm font-medium">Cooling: ${coolingCount}</span> <div class="invisible group-hover:visible absolute bottom-full left-0 mb-2 w-56 p-3 bg-surface-elevated border border-border rounded-lg shadow-lg text-xs z-10"> <p class="font-medium mb-1">Cooling Customers</p> <p class="text-text-muted">Customer activity is decreasing. No RFQs received for 31–90 days.</p> </div> </div> <div class="group relative inline-flex items-center gap-2 px-4 py-2.5 bg-danger/10 border border-danger/20 rounded-lg"> <span class="w-2.5 h-2.5 rounded-full bg-danger"></span> <span class="text-sm font-medium">Dormant: ${dormantCount}</span> <div class="invisible group-hover:visible absolute bottom-full left-0 mb-2 w-56 p-3 bg-surface-elevated border border-border rounded-lg shadow-lg text-xs z-10"> <p class="font-medium mb-1">Dormant Customers</p> <p class="text-text-muted">Customer may require re-engagement. No RFQs received for more than 90 days.</p> </div> </div> </div>`, addAttribute(search, "value"), customers.results.length === 0 ? renderTemplate`<div class="text-center py-16 bg-surface-card border border-border rounded-xl"> <div class="w-16 h-16 bg-surface-elevated rounded-full flex items-center justify-center mx-auto mb-4"> <svg class="w-8 h-8 text-text-muted" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5"><path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"></path><circle cx="9" cy="7" r="4"></circle></svg> </div> <p class="text-text-muted">${search ? "No customers match your search." : "No customers yet."}</p> </div>` : renderTemplate`<div class="grid sm:grid-cols-2 lg:grid-cols-3 gap-4"> ${customers.results.map((c) => {
    const stats = customerStats[c.id] || { total: 0, won: 0, lost: 0, winRate: 0, totalValue: 0, lastRfqDate: null, healthStatus: "dormant" };
    const statusColor = stats.healthStatus === "active" ? "bg-success" : stats.healthStatus === "cooling" ? "bg-warning" : "bg-danger";
    return renderTemplate`<div class="group relative bg-surface-card border border-border rounded-xl p-4 hover:border-primary/50 hover:shadow-sm transition-all"> <input type="checkbox"${addAttribute(c.id, "data-customer-id")}${addAttribute(c.company_name, "data-customer-name")} class="customer-checkbox hidden absolute top-3 left-3 w-4 h-4 rounded border-border text-indigo-600 focus:ring-indigo-500 z-10"> <a${addAttribute(`/workspace/customers/${c.id}`, "href")} class="customer-link block"> <div class="flex items-start justify-between mb-3"> <div class="min-w-0 flex-1"> <div class="flex items-center gap-2"> <h3 class="card-title truncate">${c.company_name}</h3> <span${addAttribute(`w-2 h-2 rounded-full ${statusColor} shrink-0`, "class")}></span> </div> ${c.contact_person && renderTemplate`<p class="text-xs text-text-muted mt-0.5">${c.contact_person}</p>`} </div> <form method="POST" onsubmit="event.stopPropagation(); return confirm('Delete this customer?');" onclick="event.preventDefault(); event.stopPropagation();"> <input type="hidden" name="action" value="delete"> <input type="hidden" name="id"${addAttribute(c.id, "value")}> <button type="submit" class="p-1 text-text-muted hover:text-danger transition-colors opacity-0 group-hover:opacity-100" aria-label="Delete"> <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M6 18L18 6M6 6l12 12"></path></svg> </button> </form> </div> <div class="grid grid-cols-4 gap-2 text-center"> <div><p class="text-sm font-bold">${stats.total}</p><p class="text-xs text-text-muted">RFQs</p></div> <div><p class="text-sm font-bold text-success">${stats.won}</p><p class="text-xs text-text-muted">Won</p></div> <div><p class="text-sm font-bold text-danger">${stats.lost}</p><p class="text-xs text-text-muted">Lost</p></div> <div><p class="text-sm font-bold">${stats.winRate}%</p><p class="text-xs text-text-muted">Win</p></div> </div> ${stats.totalValue > 0 && renderTemplate`<p class="text-xs text-text-muted mt-3 pt-3 border-t border-border">Total Value: <span class="text-text font-medium"${addAttribute(formatCompactCurrency(stats.totalValue, defaultCurrency).full, "title")}>${formatCompactCurrency(stats.totalValue, defaultCurrency).compact}</span></p>`} <div class="mt-3 pt-3 border-t border-border space-y-1.5"> ${(c.email || c.phone) && renderTemplate`<div class="space-y-1"> ${c.email && renderTemplate`<p class="flex items-center gap-1.5 text-xs text-text-muted min-w-0"><span class="shrink-0">📧</span><span class="truncate">${c.email}</span></p>`} ${c.phone && renderTemplate`<p class="flex items-center gap-1.5 text-xs text-text-muted"><span class="shrink-0">📞</span><span class="whitespace-nowrap">${c.phone}</span></p>`} </div>`} ${stats.lastRfqDate && renderTemplate`<p class="text-xs text-text-muted whitespace-nowrap">Last RFQ: ${(/* @__PURE__ */ new Date(stats.lastRfqDate + "T00:00:00Z")).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}</p>`} </div> </a> </div>`;
  })} </div>`) })}`;
}, "C:/Sheet Metal Calculator/src/pages/workspace/customers/index.astro", void 0);

const $$file = "C:/Sheet Metal Calculator/src/pages/workspace/customers/index.astro";
const $$url = "/workspace/customers/";

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  default: $$Index,
  file: $$file,
  prerender,
  url: $$url
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
