globalThis.process ??= {}; globalThis.process.env ??= {};
import { c as createAstro, a as createComponent, f as renderComponent, r as renderTemplate, m as maybeRenderHead, b as addAttribute } from '../../../chunks/astro/server_mi8S-P_H.mjs';
import { $ as $$WorkspaceLayout } from '../../../chunks/WorkspaceLayout_Bt10In9T.mjs';
export { renderers } from '../../../renderers.mjs';

const $$Astro = createAstro("https://mfgcal.com");
const prerender = false;
const $$AuditLogs = createComponent(async ($$result, $$props, $$slots) => {
  const Astro2 = $$result.createAstro($$Astro, $$props, $$slots);
  Astro2.self = $$AuditLogs;
  const user = Astro2.locals.user;
  const can = Astro2.locals.can;
  if (!can("audit_logs", "view")) return Astro2.redirect("/workspace/403");
  const db = Astro2.locals.runtime.env.DB;
  const url = Astro2.url;
  const filterAction = url.searchParams.get("action") || "";
  const filterUser = url.searchParams.get("user") || "";
  const filterEntity = url.searchParams.get("entity") || "";
  const filterFrom = url.searchParams.get("from") || "";
  const filterTo = url.searchParams.get("to") || "";
  const page = Math.max(1, parseInt(url.searchParams.get("page") || "1"));
  const perPage = 50;
  const offset = (page - 1) * perPage;
  let where = "WHERE 1=1";
  const params = [];
  if (filterAction) {
    where += " AND a.action = ?";
    params.push(filterAction);
  }
  if (filterUser) {
    where += " AND a.user_email LIKE ?";
    params.push(`%${filterUser}%`);
  }
  if (filterEntity) {
    where += " AND a.entity_type = ?";
    params.push(filterEntity);
  }
  if (filterFrom) {
    where += " AND a.created_at >= ?";
    params.push(filterFrom);
  }
  if (filterTo) {
    where += " AND a.created_at <= ?";
    params.push(filterTo + "T23:59:59");
  }
  if (url.searchParams.get("export") === "csv" && can("audit_logs", "export")) {
    const all = await db.prepare(`SELECT a.* FROM audit_logs a ${where} ORDER BY a.created_at DESC LIMIT 10000`).bind(...params).all();
    const csv = "Timestamp,User,Action,Entity Type,Entity ID,Old Value,New Value,IP Address\n" + all.results.map((r) => `"${r.created_at}","${r.user_email}","${r.action}","${r.entity_type}","${r.entity_id || ""}","${(r.old_value || "").replace(/"/g, '""')}","${(r.new_value || "").replace(/"/g, '""')}","${r.ip_address || ""}"`).join("\n");
    return new Response(csv, { headers: { "Content-Type": "text/csv", "Content-Disposition": `attachment; filename="audit-logs-${(/* @__PURE__ */ new Date()).toISOString().slice(0, 10)}.csv"` } });
  }
  const countResult = await db.prepare(`SELECT COUNT(*) as cnt FROM audit_logs a ${where}`).bind(...params).first();
  const total = countResult?.cnt || 0;
  const totalPages = Math.ceil(total / perPage);
  const logs = await db.prepare(`SELECT a.* FROM audit_logs a ${where} ORDER BY a.created_at DESC LIMIT ? OFFSET ?`).bind(...params, perPage, offset).all();
  const actions = ["rfq.created", "rfq.updated", "rfq.deleted", "rfq.status_changed", "costing.approved", "management.approved", "file.uploaded", "file.downloaded", "customer.created", "customer.updated", "customer.deleted", "export.generated", "auth.login", "auth.logout"];
  const entities = ["rfq", "customer", "file", "export", "auth"];
  const actionLabels = {
    "rfq.created": "RFQ Created",
    "rfq.updated": "RFQ Updated",
    "rfq.deleted": "RFQ Deleted",
    "rfq.status_changed": "RFQ Status Changed",
    "costing.approved": "Costing Approved",
    "management.approved": "Mgmt Approved",
    "file.uploaded": "File Uploaded",
    "file.downloaded": "File Downloaded",
    "customer.created": "Customer Created",
    "customer.updated": "Customer Updated",
    "customer.deleted": "Customer Deleted",
    "export.generated": "Export Generated",
    "auth.login": "Login",
    "auth.logout": "Logout"
  };
  const actionColors = {
    "rfq.created": "bg-success/10 text-success",
    "rfq.updated": "bg-primary/10 text-primary",
    "rfq.deleted": "bg-danger/10 text-danger",
    "rfq.status_changed": "bg-cyan-500/10 text-cyan-400",
    "costing.approved": "bg-emerald-500/10 text-emerald-400",
    "management.approved": "bg-emerald-500/10 text-emerald-400",
    "file.uploaded": "bg-violet-500/10 text-violet-400",
    "file.downloaded": "bg-violet-500/10 text-violet-400",
    "customer.created": "bg-amber-500/10 text-amber-400",
    "customer.updated": "bg-amber-500/10 text-amber-400",
    "customer.deleted": "bg-danger/10 text-danger",
    "export.generated": "bg-blue-500/10 text-blue-400",
    "auth.login": "bg-green-500/10 text-green-400",
    "auth.logout": "bg-gray-500/10 text-gray-400"
  };
  return renderTemplate`${renderComponent($$result, "WorkspaceLayout", $$WorkspaceLayout, { "title": "Audit Logs", "user": user }, { "default": async ($$result2) => renderTemplate` ${maybeRenderHead()}<div class="space-y-6"> <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"> <div> <h1 class="heading-1-workspace">Audit Logs</h1> <p class="text-text-muted text-sm mt-1">${total} event${total !== 1 ? "s" : ""} recorded</p> </div> ${can("audit_logs", "export") && renderTemplate`<a${addAttribute(`${url.pathname}?${url.searchParams.toString()}&export=csv`, "href")} class="inline-flex items-center gap-2 px-4 py-2 bg-primary text-white rounded-lg text-sm font-medium hover:bg-primary/90 transition-colors"> <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M7 10l5 5 5-5M12 15V3"></path></svg>
Export CSV
</a>`} </div> <!-- Filters --> <form method="get" class="bg-surface-card border border-border rounded-xl p-4"> <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3"> <div> <label class="text-xs text-text-muted block mb-1">Action</label> <select name="action" class="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text"> <option value="">All actions</option> ${actions.map((a) => renderTemplate`<option${addAttribute(a, "value")}${addAttribute(filterAction === a, "selected")}>${actionLabels[a] || a}</option>`)} </select> </div> <div> <label class="text-xs text-text-muted block mb-1">User</label> <input type="text" name="user"${addAttribute(filterUser, "value")} placeholder="Email..." class="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text"> </div> <div> <label class="text-xs text-text-muted block mb-1">Entity</label> <select name="entity" class="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text"> <option value="">All entities</option> ${entities.map((e) => renderTemplate`<option${addAttribute(e, "value")}${addAttribute(filterEntity === e, "selected")}>${e}</option>`)} </select> </div> <div> <label class="text-xs text-text-muted block mb-1">From</label> <input type="date" name="from"${addAttribute(filterFrom, "value")} class="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text"> </div> <div> <label class="text-xs text-text-muted block mb-1">To</label> <input type="date" name="to"${addAttribute(filterTo, "value")} class="w-full px-3 py-2 bg-surface border border-border rounded-lg text-sm text-text"> </div> </div> <div class="flex gap-2 mt-3"> <button type="submit" class="px-4 py-2 bg-primary text-white rounded-lg text-sm font-medium hover:bg-primary/90 transition-colors">Filter</button> <a href="/workspace/settings/audit-logs" class="px-4 py-2 border border-border rounded-lg text-sm text-text-muted hover:text-text transition-colors">Clear</a> </div> </form> <!-- Log Table --> <div class="bg-surface-card border border-border rounded-xl overflow-hidden"> <div class="overflow-x-auto"> <table class="w-full text-sm"> <thead class="bg-surface text-text-muted text-xs uppercase"> <tr> <th class="px-4 py-3 text-left">Timestamp</th> <th class="px-4 py-3 text-left">User</th> <th class="px-4 py-3 text-left">Action</th> <th class="px-4 py-3 text-left">Entity</th> <th class="px-4 py-3 text-left">Details</th> <th class="px-4 py-3 text-left">IP</th> </tr> </thead> <tbody class="divide-y divide-border"> ${logs.results.length === 0 && renderTemplate`<tr><td colspan="6" class="px-4 py-8 text-center text-text-muted">No audit logs found.</td></tr>`} ${logs.results.map((log) => renderTemplate`<tr class="hover:bg-surface"> <td class="px-4 py-3 text-text-muted whitespace-nowrap text-xs">${(/* @__PURE__ */ new Date(log.created_at + "Z")).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</td> <td class="px-4 py-3 text-text truncate max-w-[160px]">${log.user_email}</td> <td class="px-4 py-3"><span${addAttribute(`text-xs px-2 py-0.5 rounded-full ${actionColors[log.action] || "bg-surface text-text-muted"}`, "class")}>${actionLabels[log.action] || log.action}</span></td> <td class="px-4 py-3 text-text-muted">${log.entity_type}${log.entity_id ? ` #${log.entity_id.slice(0, 8)}` : ""}</td> <td class="px-4 py-3 text-text-muted text-xs max-w-[200px] truncate"> ${log.old_value && log.new_value ? `Changed` : log.new_value ? "Created" : log.old_value ? "Removed" : "\u2014"} </td> <td class="px-4 py-3 text-text-muted text-xs">${log.ip_address || "\u2014"}</td> </tr>`)} </tbody> </table> </div> </div> <!-- Pagination --> ${totalPages > 1 && renderTemplate`<div class="flex items-center justify-between"> <p class="text-sm text-text-muted">Page ${page} of ${totalPages}</p> <div class="flex gap-2"> ${page > 1 && renderTemplate`<a${addAttribute(`?${new URLSearchParams({ ...Object.fromEntries(url.searchParams), page: String(page - 1) }).toString()}`, "href")} class="px-3 py-1.5 border border-border rounded-lg text-sm hover:bg-surface-card transition-colors">← Prev</a>`} ${page < totalPages && renderTemplate`<a${addAttribute(`?${new URLSearchParams({ ...Object.fromEntries(url.searchParams), page: String(page + 1) }).toString()}`, "href")} class="px-3 py-1.5 border border-border rounded-lg text-sm hover:bg-surface-card transition-colors">Next →</a>`} </div> </div>`} </div> ` })}`;
}, "C:/Sheet Metal Calculator/src/pages/workspace/settings/audit-logs.astro", void 0);

const $$file = "C:/Sheet Metal Calculator/src/pages/workspace/settings/audit-logs.astro";
const $$url = "/workspace/settings/audit-logs/";

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  default: $$AuditLogs,
  file: $$file,
  prerender,
  url: $$url
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
