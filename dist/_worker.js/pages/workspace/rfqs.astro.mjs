globalThis.process ??= {}; globalThis.process.env ??= {};
import { c as createAstro, a as createComponent, f as renderComponent, r as renderTemplate, m as maybeRenderHead, b as addAttribute } from '../../chunks/astro/server_CKlUuTrP.mjs';
import { $ as $$WorkspaceLayout } from '../../chunks/WorkspaceLayout_DQCGUBU7.mjs';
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
    query += " AND r.due_date BETWEEN date('now') AND date('now', '+7 days') AND r.status NOT IN ('won','lost','expired')";
  } else if (viewFilter === "overdue") {
    query += " AND r.due_date < date('now') AND r.status NOT IN ('won','lost','expired')";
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
  return renderTemplate`${renderComponent($$result, "WorkspaceLayout", $$WorkspaceLayout, { "title": "RFQs", "user": user }, { "default": async ($$result2) => renderTemplate` ${maybeRenderHead()}<div class="space-y-6"> <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"> <div> <h1 class="text-2xl font-semibold">RFQ Tracker</h1> <p class="text-text-muted text-sm mt-1">${rfqs.results.length} RFQ${rfqs.results.length !== 1 ? "s" : ""}</p> </div> <div class="flex gap-2"> <a href="/workspace/rfqs/pipeline" class="inline-flex items-center gap-2 px-4 py-2.5 border border-border rounded-lg text-sm hover:bg-surface-card transition-colors"> <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><rect x="1" y="3" width="6" height="18" rx="1"></rect><rect x="9" y="8" width="6" height="13" rx="1"></rect><rect x="17" y="5" width="6" height="16" rx="1"></rect></svg>
Pipeline
</a> <a href="/workspace/rfqs/new" class="inline-flex items-center gap-2 px-4 py-2.5 bg-primary hover:bg-primary-hover text-white rounded-lg text-sm font-medium transition-colors"> <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M12 5v14M5 12h14"></path></svg>
New RFQ
</a> </div> </div> <!-- Search & Filter --> <div class="flex flex-col sm:flex-row gap-3"> <form method="GET" class="relative flex-1"> <svg class="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"></circle><path d="M21 21l-4.35-4.35"></path></svg> <input type="text" name="q"${addAttribute(search, "value")} placeholder="Search RFQs..." class="w-full pl-10 pr-4 py-2.5 bg-surface-card border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors"> ${statusFilter && renderTemplate`<input type="hidden" name="status"${addAttribute(statusFilter, "value")}>`} </form> <div class="flex gap-2 flex-wrap"> <a href="/workspace/rfqs"${addAttribute(["px-3 py-2 rounded-lg text-xs border transition-colors", !statusFilter && !viewFilter ? "border-primary bg-primary/10 text-primary" : "border-border text-text-muted hover:text-text"], "class:list")}>All</a> <a href="/workspace/rfqs?view=active"${addAttribute(["px-3 py-2 rounded-lg text-xs border transition-colors", viewFilter === "active" ? "border-primary bg-primary/10 text-primary" : "border-border text-text-muted hover:text-text"], "class:list")}>Active</a> <a href="/workspace/rfqs?view=due_this_week"${addAttribute(["px-3 py-2 rounded-lg text-xs border transition-colors", viewFilter === "due_this_week" ? "border-primary bg-primary/10 text-primary" : "border-border text-text-muted hover:text-text"], "class:list")}>Due This Week</a> <a href="/workspace/rfqs?view=overdue"${addAttribute(["px-3 py-2 rounded-lg text-xs border transition-colors", viewFilter === "overdue" ? "border-primary bg-primary/10 text-primary" : "border-border text-text-muted hover:text-text"], "class:list")}>Overdue</a> ${["new", "reviewing", "costing", "quote_ready", "quote_sent", "won", "lost"].map((s) => renderTemplate`<a${addAttribute(`/workspace/rfqs?status=${s}`, "href")}${addAttribute(["px-3 py-2 rounded-lg text-xs border transition-colors capitalize", statusFilter === s ? "border-primary bg-primary/10 text-primary" : "border-border text-text-muted hover:text-text"], "class:list")}>${s.replace("_", " ")}</a>`)} </div> </div> <!-- RFQ List --> ${rfqs.results.length === 0 ? renderTemplate`<div class="text-center py-16 bg-surface-card border border-border rounded-xl"> <div class="w-16 h-16 bg-surface-elevated rounded-full flex items-center justify-center mx-auto mb-4"> <svg class="w-8 h-8 text-text-muted" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5"><path d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"></path></svg> </div> <p class="text-text-muted">${search || statusFilter || viewFilter ? "No RFQs match your filters." : "No RFQs yet."}</p> ${!search && !statusFilter && !viewFilter && renderTemplate`<a href="/workspace/rfqs/new" class="inline-block mt-3 text-sm text-primary hover:underline">Create your first RFQ →</a>`} </div>` : renderTemplate`<div class="overflow-x-auto"> <table class="w-full text-sm"> <thead> <tr class="border-b border-border text-left"> <th class="pb-3 font-medium text-text-muted text-xs">RFQ #</th> <th class="pb-3 font-medium text-text-muted text-xs">Part</th> <th class="pb-3 font-medium text-text-muted text-xs hidden sm:table-cell">Customer</th> <th class="pb-3 font-medium text-text-muted text-xs hidden md:table-cell">Due</th> <th class="pb-3 font-medium text-text-muted text-xs">Status</th> <th class="pb-3 font-medium text-text-muted text-xs hidden lg:table-cell">Priority</th> <th class="pb-3 font-medium text-text-muted text-xs hidden lg:table-cell">Value</th> </tr> </thead> <tbody class="divide-y divide-border"> ${rfqs.results.map((r) => renderTemplate`<tr class="hover:bg-surface-card/50 transition-colors"> <td class="py-3 pr-4"> <a${addAttribute(`/workspace/rfqs/${r.id}`, "href")} class="font-medium text-primary hover:underline">${r.rfq_number}</a> </td> <td class="py-3 pr-4 truncate max-w-[150px]">${r.part_name || "\u2014"}</td> <td class="py-3 pr-4 hidden sm:table-cell text-text-muted truncate max-w-[120px]">${r.customer_name || "\u2014"}</td> <td class="py-3 pr-4 hidden md:table-cell text-text-muted"> ${r.due_date ? renderTemplate`<span${addAttribute([new Date(r.due_date) < /* @__PURE__ */ new Date() && !["won", "lost", "expired"].includes(r.status) ? "text-danger" : ""], "class:list")}> ${new Date(r.due_date).toLocaleDateString()} </span>` : "\u2014"} </td> <td class="py-3 pr-4"> <span${addAttribute(["text-xs px-2 py-0.5 rounded-full capitalize", statusColors[r.status] || ""], "class:list")}>${r.status.replace("_", " ")}</span> </td> <td class="py-3 pr-4 hidden lg:table-cell"> <span${addAttribute(["text-xs capitalize", priorityColors[r.priority] || ""], "class:list")}>${r.priority}</span> </td> <td class="py-3 hidden lg:table-cell text-text-muted">${r.estimated_value ? `${r.currency_code || "INR"} ${Number(r.estimated_value).toLocaleString()}` : "\u2014"}</td> </tr>`)} </tbody> </table> </div>`} </div> ` })}`;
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
