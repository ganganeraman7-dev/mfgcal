globalThis.process ??= {}; globalThis.process.env ??= {};
import { c as createAstro, a as createComponent, d as renderComponent, r as renderTemplate, m as maybeRenderHead, b as addAttribute } from '../../../chunks/astro/server_BaikB3hC.mjs';
import { $ as $$WorkspaceLayout } from '../../../chunks/WorkspaceLayout_BOv69cEc.mjs';
export { renderers } from '../../../renderers.mjs';

const $$Astro = createAstro("https://mfgcal.com");
const prerender = false;
const $$Index = createComponent(async ($$result, $$props, $$slots) => {
  const Astro2 = $$result.createAstro($$Astro, $$props, $$slots);
  Astro2.self = $$Index;
  const user = Astro2.locals.user;
  const db = Astro2.locals.runtime.env.DB;
  const companyId = user.company_id;
  const url = Astro2.url;
  const projectFilter = url.searchParams.get("project") || "";
  const vendorFilter = url.searchParams.get("vendor") || "";
  const typeFilter = url.searchParams.get("type") || "";
  const statusFilter = url.searchParams.get("status") || "";
  const search = url.searchParams.get("q") || "";
  const page = Math.max(1, parseInt(url.searchParams.get("page") || "1"));
  const perPage = 25;
  const offset = (page - 1) * perPage;
  let where = "f.company_id = ? AND f.deleted_at IS NULL";
  const params = [companyId];
  if (projectFilter) {
    where += " AND f.project_id = ?";
    params.push(projectFilter);
  }
  if (vendorFilter) {
    where += " AND f.vendor_id = ?";
    params.push(vendorFilter);
  }
  if (typeFilter) {
    where += ` AND LOWER(f.title) LIKE ?`;
    params.push(`%${typeFilter.toLowerCase()}%`);
  }
  if (statusFilter) {
    where += " AND f.status = ?";
    params.push(statusFilter);
  }
  if (search) {
    where += " AND (f.ftg_number LIKE ? OR f.title LIKE ?)";
    params.push(`%${search}%`, `%${search}%`);
  }
  const countRow = await db.prepare(`SELECT COUNT(*) as c FROM ftgs f WHERE ${where}`).bind(...params).first();
  const totalCount = countRow?.c || 0;
  const totalPages = Math.ceil(totalCount / perPage);
  const ftgs = await db.prepare(`
  SELECT f.*, v.name as vendor_name, p.name as project_name,
    (SELECT a.title FROM ftg_activities a WHERE a.ftg_id = f.id AND a.deleted_at IS NULL ORDER BY a.created_at DESC LIMIT 1) as current_activity,
    (SELECT COUNT(*) FROM ftg_activities a WHERE a.ftg_id = f.id AND a.deleted_at IS NULL) as total_activities,
    (SELECT COUNT(*) FROM ftg_activities a WHERE a.ftg_id = f.id AND a.status = 'completed' AND a.deleted_at IS NULL) as completed_activities
  FROM ftgs f
  LEFT JOIN vendors v ON f.vendor_id = v.id
  LEFT JOIN ftg_projects p ON f.project_id = p.id
  WHERE ${where}
  ORDER BY f.created_at DESC
  LIMIT ? OFFSET ?
`).bind(...params, perPage, offset).all();
  const [projects, vendors] = await Promise.all([
    db.prepare("SELECT id, name FROM ftg_projects WHERE company_id = ? AND deleted_at IS NULL ORDER BY name").bind(companyId).all(),
    db.prepare("SELECT id, name FROM vendors WHERE company_id = ? AND deleted_at IS NULL ORDER BY name").bind(companyId).all()
  ]);
  function ftgType(title) {
    const t = title.toLowerCase();
    if (t.includes("tool")) return "Tool";
    if (t.includes("fixture")) return "Fixture";
    if (t.includes("gauge")) return "Gauge";
    return "Other";
  }
  function progress(row) {
    if (!row.total_activities || row.total_activities === 0) return 0;
    return Math.round(row.completed_activities / row.total_activities * 100);
  }
  function delayDays(dueDate, status) {
    if (!dueDate || status === "completed") return null;
    const diff = Math.ceil((Date.now() - new Date(dueDate).getTime()) / 864e5);
    return diff > 0 ? diff : null;
  }
  function statusBadge(status) {
    const map = { draft: "bg-gray-500/10 text-gray-400", in_progress: "bg-blue-500/10 text-blue-500", completed: "bg-success/10 text-success", delayed: "bg-danger/10 text-danger", ready_for_dispatch: "bg-purple-500/10 text-purple-400" };
    return map[status] || "bg-gray-500/10 text-gray-400";
  }
  function typeBadge(type) {
    const map = { Tool: "bg-blue-500/10 text-blue-500", Fixture: "bg-warning/10 text-warning", Gauge: "bg-purple-500/10 text-purple-400", Other: "bg-gray-500/10 text-gray-400" };
    return map[type] || "bg-gray-500/10 text-gray-400";
  }
  function qs(overrides = {}) {
    const p = new URLSearchParams();
    if (projectFilter) p.set("project", projectFilter);
    if (vendorFilter) p.set("vendor", vendorFilter);
    if (typeFilter) p.set("type", typeFilter);
    if (statusFilter) p.set("status", statusFilter);
    if (search) p.set("q", search);
    for (const [k, v] of Object.entries(overrides)) {
      if (v) p.set(k, v);
      else p.delete(k);
    }
    const s = p.toString();
    return s ? `?${s}` : "";
  }
  return renderTemplate`${renderComponent($$result, "WorkspaceLayout", $$WorkspaceLayout, { "title": "FTG Register", "user": user }, { "default": async ($$result2) => renderTemplate` ${maybeRenderHead()}<div class="space-y-5"> <!-- Header --> <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"> <div> <h1 class="text-2xl font-bold">FTG Register</h1> <p class="text-text-muted text-sm mt-1">${totalCount} record${totalCount !== 1 ? "s" : ""}</p> </div> <a href="/workspace/ftg/ftgs/new/" class="inline-flex items-center gap-2 px-4 py-2 bg-primary text-white rounded-lg text-sm font-medium hover:bg-primary/90 transition-colors"> <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M12 5v14M5 12h14"></path></svg>
New FTG
</a> </div> <!-- Filters + Search --> <form method="get" class="flex flex-wrap gap-3 items-end"> <div class="flex flex-col gap-1"> <label class="text-[11px] text-text-muted font-medium uppercase tracking-wider">Search</label> <input type="text" name="q"${addAttribute(search, "value")} placeholder="FTG number or name..." class="bg-surface-card border border-border rounded-lg px-3 py-2 text-sm w-48"> </div> <div class="flex flex-col gap-1"> <label class="text-[11px] text-text-muted font-medium uppercase tracking-wider">Project</label> <select name="project" class="bg-surface-card border border-border rounded-lg px-3 py-2 text-sm"> <option value="">All Projects</option> ${projects.results.map((p) => renderTemplate`<option${addAttribute(p.id, "value")}${addAttribute(projectFilter === p.id, "selected")}>${p.name}</option>`)} </select> </div> <div class="flex flex-col gap-1"> <label class="text-[11px] text-text-muted font-medium uppercase tracking-wider">Vendor</label> <select name="vendor" class="bg-surface-card border border-border rounded-lg px-3 py-2 text-sm"> <option value="">All Vendors</option> ${vendors.results.map((v) => renderTemplate`<option${addAttribute(v.id, "value")}${addAttribute(vendorFilter === v.id, "selected")}>${v.name}</option>`)} </select> </div> <div class="flex flex-col gap-1"> <label class="text-[11px] text-text-muted font-medium uppercase tracking-wider">Type</label> <select name="type" class="bg-surface-card border border-border rounded-lg px-3 py-2 text-sm"> <option value="">All Types</option> ${["tool", "fixture", "gauge"].map((t) => renderTemplate`<option${addAttribute(t, "value")}${addAttribute(typeFilter === t, "selected")}>${t.charAt(0).toUpperCase() + t.slice(1)}</option>`)} </select> </div> <div class="flex flex-col gap-1"> <label class="text-[11px] text-text-muted font-medium uppercase tracking-wider">Status</label> <select name="status" class="bg-surface-card border border-border rounded-lg px-3 py-2 text-sm"> <option value="">All Status</option> ${["draft", "in_progress", "completed", "delayed", "ready_for_dispatch"].map((s) => renderTemplate`<option${addAttribute(s, "value")}${addAttribute(statusFilter === s, "selected")}>${s.replace(/_/g, " ")}</option>`)} </select> </div> <button type="submit" class="px-4 py-2 bg-primary text-white rounded-lg text-sm font-medium hover:bg-primary/90 transition-colors">Filter</button> <a href="/workspace/ftg/ftgs/" class="px-4 py-2 border border-border rounded-lg text-sm text-text-muted hover:text-text hover:bg-surface-card transition-colors">Reset</a> </form> <!-- Table --> <div class="bg-surface-card border border-border rounded-xl overflow-hidden"> <div class="overflow-x-auto"> <table class="w-full text-sm"> <thead> <tr class="border-b border-border text-left"> <th class="px-4 py-3 text-xs font-semibold text-text-muted uppercase">FTG Number</th> <th class="px-4 py-3 text-xs font-semibold text-text-muted uppercase">FTG Name</th> <th class="px-4 py-3 text-xs font-semibold text-text-muted uppercase">Type</th> <th class="px-4 py-3 text-xs font-semibold text-text-muted uppercase">Vendor</th> <th class="px-4 py-3 text-xs font-semibold text-text-muted uppercase">Current Activity</th> <th class="px-4 py-3 text-xs font-semibold text-text-muted uppercase">Progress</th> <th class="px-4 py-3 text-xs font-semibold text-text-muted uppercase">Target Date</th> <th class="px-4 py-3 text-xs font-semibold text-text-muted uppercase">Delay</th> <th class="px-4 py-3 text-xs font-semibold text-text-muted uppercase">Status</th> </tr> </thead> <tbody class="divide-y divide-border"> ${ftgs.results.length === 0 ? renderTemplate`<tr><td colspan="9" class="px-4 py-12 text-center text-text-muted">No FTGs found.</td></tr>` : ftgs.results.map((f) => {
    const type = ftgType(f.title);
    const pct = progress(f);
    const delay = delayDays(f.due_date, f.status);
    return renderTemplate`<tr class="hover:bg-surface-card/50 transition-colors"> <td class="px-4 py-3"> <a${addAttribute(`/workspace/ftg/ftgs/${f.id}/`, "href")} class="font-mono text-xs text-primary hover:underline">${f.ftg_number}</a> </td> <td class="px-4 py-3"> <a${addAttribute(`/workspace/ftg/ftgs/${f.id}/`, "href")} class="font-medium hover:text-primary">${f.title}</a> </td> <td class="px-4 py-3"><span${addAttribute(["px-2 py-0.5 rounded-full text-[11px] font-medium", typeBadge(type)], "class:list")}>${type}</span></td> <td class="px-4 py-3 text-text-muted">${f.vendor_name || "\u2014"}</td> <td class="px-4 py-3 text-text-muted text-xs max-w-[150px] truncate">${f.current_activity || "\u2014"}</td> <td class="px-4 py-3"> <div class="flex items-center gap-2"> <div class="flex-1 h-2 bg-gray-700 rounded-full max-w-[50px]"><div class="h-full rounded-full bg-primary"${addAttribute(`width:${pct}%`, "style")}></div></div> <span class="text-xs text-text-muted">${pct}%</span> </div> </td> <td class="px-4 py-3 text-text-muted text-xs">${f.due_date || "\u2014"}</td> <td class="px-4 py-3"> ${delay ? renderTemplate`<span class="text-danger text-xs font-medium">${delay}d</span>` : renderTemplate`<span class="text-text-muted text-xs">—</span>`} </td> <td class="px-4 py-3"><span${addAttribute(["px-2 py-0.5 rounded-full text-[11px] font-medium", statusBadge(f.status)], "class:list")}>${f.status.replace(/_/g, " ")}</span></td> </tr>`;
  })} </tbody> </table> </div> <!-- Pagination --> ${totalPages > 1 && renderTemplate`<div class="flex items-center justify-between px-4 py-3 border-t border-border"> <p class="text-xs text-text-muted">Page ${page} of ${totalPages}</p> <div class="flex gap-1"> ${page > 1 && renderTemplate`<a${addAttribute(`/workspace/ftg/ftgs/${qs({ page: String(page - 1) })}`, "href")} class="px-3 py-1.5 rounded-lg border border-border text-xs hover:bg-surface-card">Prev</a>`} ${page < totalPages && renderTemplate`<a${addAttribute(`/workspace/ftg/ftgs/${qs({ page: String(page + 1) })}`, "href")} class="px-3 py-1.5 rounded-lg border border-border text-xs hover:bg-surface-card">Next</a>`} </div> </div>`} </div> </div> ` })}`;
}, "C:/Sheet Metal Calculator/src/pages/workspace/ftg/ftgs/index.astro", void 0);

const $$file = "C:/Sheet Metal Calculator/src/pages/workspace/ftg/ftgs/index.astro";
const $$url = "/workspace/ftg/ftgs/";

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  default: $$Index,
  file: $$file,
  prerender,
  url: $$url
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
