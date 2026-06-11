globalThis.process ??= {}; globalThis.process.env ??= {};
import { c as createAstro, a as createComponent, f as renderComponent, r as renderTemplate, m as maybeRenderHead, b as addAttribute, F as Fragment } from '../../chunks/astro/server_CKlUuTrP.mjs';
import { $ as $$WorkspaceLayout } from '../../chunks/WorkspaceLayout_D4AJDwuY.mjs';
import { c as computeMetrics, t as todayIST, D as DATE_NOW_IST } from '../../chunks/rfq-filters_C3sM_JAF.mjs';
/* empty css                                    */
export { renderers } from '../../renderers.mjs';

const $$Astro = createAstro("https://mfgcal.com");
const prerender = false;
const $$Index = createComponent(async ($$result, $$props, $$slots) => {
  const Astro2 = $$result.createAstro($$Astro, $$props, $$slots);
  Astro2.self = $$Index;
  const user = Astro2.locals.user;
  const db = Astro2.locals.runtime.env.DB;
  const search = Astro2.url.searchParams.get("q") || "";
  const statusFilter = Astro2.url.searchParams.get("status") || "";
  const viewFilter = Astro2.url.searchParams.get("view") || "";
  let query = "SELECT r.*, c.company_name as customer_name FROM rfqs r LEFT JOIN customers c ON r.customer_id = c.id WHERE r.user_id = ?";
  const params = [user.id];
  if (viewFilter === "active") {
    query += " AND r.status NOT IN ('won','lost','expired')";
  } else if (viewFilter === "due_this_week") {
    query += ` AND r.due_date BETWEEN ${DATE_NOW_IST} AND date('now','+5 hours','+30 minutes','+7 days')`;
  } else if (viewFilter === "overdue") {
    query += ` AND r.due_date < ${DATE_NOW_IST}`;
  } else if (statusFilter) {
    query += " AND r.status = ?";
    params.push(statusFilter);
  }
  if (search) {
    query += " AND (r.rfq_number LIKE ? OR r.part_name LIKE ?)";
    params.push(`%${search}%`, `%${search}%`);
  }
  query += " ORDER BY r.created_at DESC";
  const rfqs = await db.prepare(query).bind(...params).all();
  const allRfqs = await db.prepare("SELECT status, due_date, estimated_value, currency_code FROM rfqs WHERE user_id = ?").bind(user.id).all();
  const { totalRfqs, pipelineValue, dueThisWeekCount: dueThisWeek, overdueCount } = computeMetrics(allRfqs.results);
  const today = todayIST();
  const statusColors = {
    new: "bg-blue-500/10 text-blue-400",
    reviewing: "bg-purple-500/10 text-purple-400",
    costing: "bg-amber-500/10 text-amber-400",
    "quote_ready": "bg-cyan-500/10 text-cyan-400",
    "quote_sent": "bg-indigo-500/10 text-indigo-400",
    won: "bg-success/10 text-success",
    lost: "bg-danger/10 text-danger",
    expired: "bg-surface-elevated text-text-muted"
  };
  const priorityColors = {
    low: "text-text-muted",
    medium: "text-warning",
    high: "text-orange-400",
    critical: "text-danger"
  };
  return renderTemplate`${renderComponent($$result, "WorkspaceLayout", $$WorkspaceLayout, { "title": "RFQs", "user": user, "data-astro-cid-4kj4sjcf": true }, { "default": async ($$result2) => renderTemplate` ${maybeRenderHead()}<div class="space-y-4 sm:space-y-6" data-astro-cid-4kj4sjcf> <!-- Header --> <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4" data-astro-cid-4kj4sjcf> <div data-astro-cid-4kj4sjcf> <h1 class="heading-1-workspace" data-astro-cid-4kj4sjcf>RFQ Tracker</h1> <p class="text-text-muted text-sm mt-1" data-astro-cid-4kj4sjcf>${rfqs.results.length} RFQ${rfqs.results.length !== 1 ? "s" : ""}</p> </div> <div class="flex gap-2" data-astro-cid-4kj4sjcf> <a href="/workspace/rfqs/pipeline" class="inline-flex items-center gap-2 px-4 py-2.5 border border-border rounded-lg text-sm hover:bg-surface-card transition-colors" data-astro-cid-4kj4sjcf> <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" data-astro-cid-4kj4sjcf><rect x="1" y="3" width="6" height="18" rx="1" data-astro-cid-4kj4sjcf></rect><rect x="9" y="8" width="6" height="13" rx="1" data-astro-cid-4kj4sjcf></rect><rect x="17" y="5" width="6" height="16" rx="1" data-astro-cid-4kj4sjcf></rect></svg>
Pipeline
</a> <a href="/workspace/rfqs/new" class="inline-flex items-center gap-2 px-4 py-2.5 bg-primary hover:bg-primary-hover text-white rounded-lg text-sm font-medium transition-colors" data-astro-cid-4kj4sjcf> <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" data-astro-cid-4kj4sjcf><path d="M12 5v14M5 12h14" data-astro-cid-4kj4sjcf></path></svg>
New RFQ
</a> </div> </div> <!-- Dashboard Summary --> <div class="grid grid-cols-2 lg:grid-cols-4 gap-3" data-astro-cid-4kj4sjcf> <div class="bg-surface-card border border-border rounded-lg p-3 sm:p-4" data-astro-cid-4kj4sjcf> <p class="text-text-muted text-xs" data-astro-cid-4kj4sjcf>Total RFQs</p> <p class="text-xl font-semibold mt-1" data-astro-cid-4kj4sjcf>${totalRfqs}</p> </div> <div class="bg-surface-card border border-border rounded-lg p-3 sm:p-4" data-astro-cid-4kj4sjcf> <p class="text-text-muted text-xs" data-astro-cid-4kj4sjcf>Pipeline Value</p> <p class="text-xl font-semibold mt-1" data-astro-cid-4kj4sjcf>₹${pipelineValue.toLocaleString()}</p> </div> <div class="bg-surface-card border border-border rounded-lg p-3 sm:p-4" data-astro-cid-4kj4sjcf> <p class="text-text-muted text-xs" data-astro-cid-4kj4sjcf>Due This Week</p> <p class="text-xl font-semibold mt-1" data-astro-cid-4kj4sjcf>${dueThisWeek}</p> </div> <div class="bg-surface-card border border-border rounded-lg p-3 sm:p-4" data-astro-cid-4kj4sjcf> <p class="text-text-muted text-xs" data-astro-cid-4kj4sjcf>Overdue</p> <p${addAttribute(["text-xl font-semibold mt-1", overdueCount > 0 ? "text-danger" : ""], "class:list")} data-astro-cid-4kj4sjcf>${overdueCount}</p> </div> </div> <!-- Search --> <form method="GET" class="relative" data-astro-cid-4kj4sjcf> <svg class="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" data-astro-cid-4kj4sjcf><circle cx="11" cy="11" r="8" data-astro-cid-4kj4sjcf></circle><path d="M21 21l-4.35-4.35" data-astro-cid-4kj4sjcf></path></svg> <input type="text" name="q"${addAttribute(search, "value")} placeholder="Search RFQs..." class="w-full pl-10 pr-4 py-2.5 bg-surface-card border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors" data-astro-cid-4kj4sjcf> ${statusFilter && renderTemplate`<input type="hidden" name="status"${addAttribute(statusFilter, "value")} data-astro-cid-4kj4sjcf>`} </form> <!-- Scrollable Chip Filters --> <div class="overflow-x-auto -mx-4 px-4 sm:mx-0 sm:px-0 scrollbar-hide" data-astro-cid-4kj4sjcf> <div class="flex gap-2 w-max sm:w-auto sm:flex-wrap" data-astro-cid-4kj4sjcf> <a href="/workspace/rfqs"${addAttribute(["px-3 py-1.5 rounded-full text-xs border whitespace-nowrap transition-colors", !statusFilter && !viewFilter ? "border-primary bg-primary/10 text-primary" : "border-border text-text-muted hover:text-text"], "class:list")} data-astro-cid-4kj4sjcf>All</a> <a href="/workspace/rfqs?view=active"${addAttribute(["px-3 py-1.5 rounded-full text-xs border whitespace-nowrap transition-colors", viewFilter === "active" ? "border-primary bg-primary/10 text-primary" : "border-border text-text-muted hover:text-text"], "class:list")} data-astro-cid-4kj4sjcf>Active</a> <a href="/workspace/rfqs?view=due_this_week"${addAttribute(["px-3 py-1.5 rounded-full text-xs border whitespace-nowrap transition-colors", viewFilter === "due_this_week" ? "border-primary bg-primary/10 text-primary" : "border-border text-text-muted hover:text-text"], "class:list")} data-astro-cid-4kj4sjcf>Due This Week</a> <a href="/workspace/rfqs?view=overdue"${addAttribute(["px-3 py-1.5 rounded-full text-xs border whitespace-nowrap transition-colors", viewFilter === "overdue" ? "border-primary bg-primary/10 text-primary" : "border-border text-text-muted hover:text-text"], "class:list")} data-astro-cid-4kj4sjcf>Overdue</a> ${["new", "reviewing", "costing", "quote_ready", "quote_sent", "won", "lost"].map((s) => renderTemplate`<a${addAttribute(`/workspace/rfqs?status=${s}`, "href")}${addAttribute(["px-3 py-1.5 rounded-full text-xs border whitespace-nowrap transition-colors capitalize", statusFilter === s ? "border-primary bg-primary/10 text-primary" : "border-border text-text-muted hover:text-text"], "class:list")} data-astro-cid-4kj4sjcf>${s.replace("_", " ")}</a>`)} </div> </div> <!-- RFQ List --> ${rfqs.results.length === 0 ? renderTemplate`<div class="text-center py-16 bg-surface-card border border-border rounded-xl" data-astro-cid-4kj4sjcf> <div class="w-16 h-16 bg-surface-elevated rounded-full flex items-center justify-center mx-auto mb-4" data-astro-cid-4kj4sjcf> <svg class="w-8 h-8 text-text-muted" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5" data-astro-cid-4kj4sjcf><path d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" data-astro-cid-4kj4sjcf></path></svg> </div> <p class="text-text-muted" data-astro-cid-4kj4sjcf>${search || statusFilter || viewFilter ? "No RFQs match your filters." : "No RFQs yet."}</p> ${!search && !statusFilter && !viewFilter && renderTemplate`<a href="/workspace/rfqs/new" class="inline-block mt-3 text-sm text-primary hover:underline" data-astro-cid-4kj4sjcf>Create your first RFQ →</a>`} </div>` : renderTemplate`${renderComponent($$result2, "Fragment", Fragment, { "data-astro-cid-4kj4sjcf": true }, { "default": async ($$result3) => renderTemplate`<div class="space-y-3 lg:hidden" data-astro-cid-4kj4sjcf> ${rfqs.results.map((r) => renderTemplate`<a${addAttribute(`/workspace/rfqs/${r.id}`, "href")} class="block bg-surface-card border border-border rounded-lg p-4 hover:border-primary/50 transition-colors" data-astro-cid-4kj4sjcf> <div class="flex items-start justify-between gap-2" data-astro-cid-4kj4sjcf> <div class="min-w-0" data-astro-cid-4kj4sjcf> <p class="font-medium text-primary text-sm" data-astro-cid-4kj4sjcf>${r.rfq_number}</p> <p class="text-sm truncate mt-0.5" data-astro-cid-4kj4sjcf>${r.part_name || "\u2014"}</p> </div> <span${addAttribute(["text-xs px-2 py-0.5 rounded-full capitalize shrink-0", statusColors[r.status] || ""], "class:list")} data-astro-cid-4kj4sjcf>${r.status.replace("_", " ")}</span> </div> <div class="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-text-muted" data-astro-cid-4kj4sjcf> ${r.customer_name && renderTemplate`<span data-astro-cid-4kj4sjcf>${r.customer_name}</span>`} ${r.due_date && renderTemplate`<span${addAttribute([r.due_date < today && !["won", "lost", "expired"].includes(r.status) ? "text-danger" : ""], "class:list")} data-astro-cid-4kj4sjcf>
Due ${(/* @__PURE__ */ new Date(r.due_date + "T00:00:00Z")).toLocaleDateString()} </span>`} ${r.priority && renderTemplate`<span${addAttribute(["capitalize", priorityColors[r.priority] || ""], "class:list")} data-astro-cid-4kj4sjcf>${r.priority}</span>`} ${r.estimated_value && renderTemplate`<span data-astro-cid-4kj4sjcf>${r.currency_code || "INR"} ${Number(r.estimated_value).toLocaleString()}</span>`} </div> </a>`)} </div> <div class="hidden lg:block overflow-x-auto" data-astro-cid-4kj4sjcf> <table class="w-full text-sm" data-astro-cid-4kj4sjcf> <thead data-astro-cid-4kj4sjcf> <tr class="border-b border-border text-left" data-astro-cid-4kj4sjcf> <th class="pb-3 font-medium text-text-muted text-xs" data-astro-cid-4kj4sjcf>RFQ #</th> <th class="pb-3 font-medium text-text-muted text-xs" data-astro-cid-4kj4sjcf>Part</th> <th class="pb-3 font-medium text-text-muted text-xs" data-astro-cid-4kj4sjcf>Customer</th> <th class="pb-3 font-medium text-text-muted text-xs" data-astro-cid-4kj4sjcf>Due</th> <th class="pb-3 font-medium text-text-muted text-xs" data-astro-cid-4kj4sjcf>Status</th> <th class="pb-3 font-medium text-text-muted text-xs" data-astro-cid-4kj4sjcf>Priority</th> <th class="pb-3 font-medium text-text-muted text-xs" data-astro-cid-4kj4sjcf>Value</th> </tr> </thead> <tbody class="divide-y divide-border" data-astro-cid-4kj4sjcf> ${rfqs.results.map((r) => renderTemplate`<tr class="hover:bg-surface-card/50 transition-colors" data-astro-cid-4kj4sjcf> <td class="py-3 pr-4" data-astro-cid-4kj4sjcf><a${addAttribute(`/workspace/rfqs/${r.id}`, "href")} class="font-medium text-primary hover:underline" data-astro-cid-4kj4sjcf>${r.rfq_number}</a></td> <td class="py-3 pr-4 truncate max-w-[150px]" data-astro-cid-4kj4sjcf>${r.part_name || "\u2014"}</td> <td class="py-3 pr-4 text-text-muted truncate max-w-[120px]" data-astro-cid-4kj4sjcf>${r.customer_name || "\u2014"}</td> <td class="py-3 pr-4 text-text-muted" data-astro-cid-4kj4sjcf> ${r.due_date ? renderTemplate`<span${addAttribute([r.due_date < today && !["won", "lost", "expired"].includes(r.status) ? "text-danger" : ""], "class:list")} data-astro-cid-4kj4sjcf> ${(/* @__PURE__ */ new Date(r.due_date + "T00:00:00Z")).toLocaleDateString()} </span>` : "\u2014"} </td> <td class="py-3 pr-4" data-astro-cid-4kj4sjcf><span${addAttribute(["text-xs px-2 py-0.5 rounded-full capitalize", statusColors[r.status] || ""], "class:list")} data-astro-cid-4kj4sjcf>${r.status.replace("_", " ")}</span></td> <td class="py-3 pr-4" data-astro-cid-4kj4sjcf><span${addAttribute(["text-xs capitalize", priorityColors[r.priority] || ""], "class:list")} data-astro-cid-4kj4sjcf>${r.priority}</span></td> <td class="py-3 text-text-muted" data-astro-cid-4kj4sjcf>${r.estimated_value ? `${r.currency_code || "INR"} ${Number(r.estimated_value).toLocaleString()}` : "\u2014"}</td> </tr>`)} </tbody> </table> </div> ` })}`} </div> ` })} `;
}, "C:/Sheet Metal Calculator/src/pages/workspace/rfqs/index.astro", void 0);

const $$file = "C:/Sheet Metal Calculator/src/pages/workspace/rfqs/index.astro";
const $$url = "/workspace/rfqs";

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  default: $$Index,
  file: $$file,
  prerender,
  url: $$url
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
