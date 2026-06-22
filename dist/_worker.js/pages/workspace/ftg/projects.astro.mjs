globalThis.process ??= {}; globalThis.process.env ??= {};
import { c as createAstro, a as createComponent, d as renderComponent, r as renderTemplate, b as addAttribute, m as maybeRenderHead } from '../../../chunks/astro/server_BaikB3hC.mjs';
import { $ as $$WorkspaceLayout } from '../../../chunks/WorkspaceLayout_BOv69cEc.mjs';
export { renderers } from '../../../renderers.mjs';

var __freeze = Object.freeze;
var __defProp = Object.defineProperty;
var __template = (cooked, raw) => __freeze(__defProp(cooked, "raw", { value: __freeze(raw || cooked.slice()) }));
var _a;
const $$Astro = createAstro("https://mfgcal.com");
const prerender = false;
const $$Index = createComponent(async ($$result, $$props, $$slots) => {
  const Astro2 = $$result.createAstro($$Astro, $$props, $$slots);
  Astro2.self = $$Index;
  const user = Astro2.locals.user;
  const db = Astro2.locals.runtime.env.DB;
  const companyId = user.company_id;
  const statusFilter = Astro2.url.searchParams.get("status") || "";
  let where = "p.company_id = ?";
  const params = [companyId];
  if (statusFilter) {
    where += " AND p.status = ?";
    params.push(statusFilter);
  }
  const projects = await db.prepare(`
  SELECT p.*, c.company_name as customer_name,
    (SELECT COUNT(*) FROM ftgs f WHERE f.project_id = p.id) as total_ftgs,
    (SELECT COUNT(*) FROM ftgs f WHERE f.project_id = p.id AND f.status = 'delayed') as delayed_ftgs,
    (SELECT COUNT(*) FROM ftgs f WHERE f.project_id = p.id AND f.status = 'completed') as completed_ftgs
  FROM ftg_projects p
  LEFT JOIN customers c ON p.customer_id = c.id
  WHERE ${where}
  ORDER BY p.created_at DESC
`).bind(...params).all();
  function readiness(row) {
    if (!row.total_ftgs || row.total_ftgs === 0) return 0;
    return Math.round(row.completed_ftgs / row.total_ftgs * 100);
  }
  function statusBadge(status) {
    const map = {
      active: "bg-blue-500/10 text-blue-500",
      completed: "bg-success/10 text-success",
      delayed: "bg-danger/10 text-danger",
      archived: "bg-gray-500/10 text-gray-400"
    };
    return map[status] || "bg-gray-500/10 text-gray-400";
  }
  return renderTemplate`${renderComponent($$result, "WorkspaceLayout", $$WorkspaceLayout, { "title": "FTG Projects", "user": user }, { "default": async ($$result2) => renderTemplate(_a || (_a = __template([" ", '<div class="space-y-5"> <!-- Header --> <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"> <div> <h1 class="text-2xl font-bold">Projects</h1> <p class="text-text-muted text-sm mt-1">', " project", '</p> </div> <a href="/workspace/ftg/projects/new/" class="inline-flex items-center gap-2 px-4 py-2 bg-primary text-white rounded-lg text-sm font-medium hover:bg-primary/90 transition-colors"> <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M12 5v14M5 12h14"></path></svg>\nNew Project\n</a> </div> <!-- Status Filter --> <div class="flex gap-2"> ', ' </div> <!-- Table --> <div class="bg-surface-card border border-border rounded-xl overflow-hidden"> <div class="overflow-x-auto"> <table class="w-full text-sm"> <thead> <tr class="border-b border-border text-left"> <th class="px-4 py-3 text-xs font-semibold text-text-muted uppercase tracking-wider">Project Code</th> <th class="px-4 py-3 text-xs font-semibold text-text-muted uppercase tracking-wider">Project Name</th> <th class="px-4 py-3 text-xs font-semibold text-text-muted uppercase tracking-wider">Customer</th> <th class="px-4 py-3 text-xs font-semibold text-text-muted uppercase tracking-wider">Program</th> <th class="px-4 py-3 text-xs font-semibold text-text-muted uppercase tracking-wider">SOP Date</th> <th class="px-4 py-3 text-xs font-semibold text-text-muted uppercase tracking-wider">Readiness</th> <th class="px-4 py-3 text-xs font-semibold text-text-muted uppercase tracking-wider">Total FTGs</th> <th class="px-4 py-3 text-xs font-semibold text-text-muted uppercase tracking-wider">Delayed</th> <th class="px-4 py-3 text-xs font-semibold text-text-muted uppercase tracking-wider">Status</th> <th class="px-4 py-3 text-xs font-semibold text-text-muted uppercase tracking-wider">Actions</th> </tr> </thead> <tbody class="divide-y divide-border"> ', " </tbody> </table> </div> </div> </div> <script>\n    document.querySelectorAll('[data-archive]').forEach(btn => {\n      btn.addEventListener('click', async (e) => {\n        const id = e.currentTarget.dataset.archive;\n        if (!confirm('Archive this project?')) return;\n        const res = await fetch(`/workspace/ftg/projects/${id}/archive/`, { method: 'POST' });\n        if (res.ok) location.reload();\n      });\n    });\n  <\/script> "], [" ", '<div class="space-y-5"> <!-- Header --> <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"> <div> <h1 class="text-2xl font-bold">Projects</h1> <p class="text-text-muted text-sm mt-1">', " project", '</p> </div> <a href="/workspace/ftg/projects/new/" class="inline-flex items-center gap-2 px-4 py-2 bg-primary text-white rounded-lg text-sm font-medium hover:bg-primary/90 transition-colors"> <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M12 5v14M5 12h14"></path></svg>\nNew Project\n</a> </div> <!-- Status Filter --> <div class="flex gap-2"> ', ' </div> <!-- Table --> <div class="bg-surface-card border border-border rounded-xl overflow-hidden"> <div class="overflow-x-auto"> <table class="w-full text-sm"> <thead> <tr class="border-b border-border text-left"> <th class="px-4 py-3 text-xs font-semibold text-text-muted uppercase tracking-wider">Project Code</th> <th class="px-4 py-3 text-xs font-semibold text-text-muted uppercase tracking-wider">Project Name</th> <th class="px-4 py-3 text-xs font-semibold text-text-muted uppercase tracking-wider">Customer</th> <th class="px-4 py-3 text-xs font-semibold text-text-muted uppercase tracking-wider">Program</th> <th class="px-4 py-3 text-xs font-semibold text-text-muted uppercase tracking-wider">SOP Date</th> <th class="px-4 py-3 text-xs font-semibold text-text-muted uppercase tracking-wider">Readiness</th> <th class="px-4 py-3 text-xs font-semibold text-text-muted uppercase tracking-wider">Total FTGs</th> <th class="px-4 py-3 text-xs font-semibold text-text-muted uppercase tracking-wider">Delayed</th> <th class="px-4 py-3 text-xs font-semibold text-text-muted uppercase tracking-wider">Status</th> <th class="px-4 py-3 text-xs font-semibold text-text-muted uppercase tracking-wider">Actions</th> </tr> </thead> <tbody class="divide-y divide-border"> ', " </tbody> </table> </div> </div> </div> <script>\n    document.querySelectorAll('[data-archive]').forEach(btn => {\n      btn.addEventListener('click', async (e) => {\n        const id = e.currentTarget.dataset.archive;\n        if (!confirm('Archive this project?')) return;\n        const res = await fetch(\\`/workspace/ftg/projects/\\${id}/archive/\\`, { method: 'POST' });\n        if (res.ok) location.reload();\n      });\n    });\n  <\/script> "])), maybeRenderHead(), projects.results.length, projects.results.length !== 1 ? "s" : "", ["", "active", "completed", "delayed", "archived"].map((s) => renderTemplate`<a${addAttribute(s ? `/workspace/ftg/projects/?status=${s}` : "/workspace/ftg/projects/", "href")}${addAttribute(["px-3 py-1.5 rounded-lg text-xs font-medium transition-colors", statusFilter === s ? "bg-primary text-white" : "bg-surface-card border border-border text-text-muted hover:text-text"], "class:list")}> ${s ? s.charAt(0).toUpperCase() + s.slice(1) : "All"} </a>`), projects.results.length === 0 ? renderTemplate`<tr><td colspan="10" class="px-4 py-12 text-center text-text-muted">No projects found. Create your first project to get started.</td></tr>` : projects.results.map((p) => {
    const pct = readiness(p);
    return renderTemplate`<tr class="hover:bg-surface-card/50 transition-colors"> <td class="px-4 py-3 font-mono text-xs">${p.project_code || "\u2014"}</td> <td class="px-4 py-3"> <a${addAttribute(`/workspace/ftg/projects/${p.id}/`, "href")} class="font-medium text-primary hover:underline">${p.name}</a> </td> <td class="px-4 py-3 text-text-muted">${p.customer_name || "\u2014"}</td> <td class="px-4 py-3 text-text-muted">${p.program || "\u2014"}</td> <td class="px-4 py-3 text-text-muted">${p.sop_date || "\u2014"}</td> <td class="px-4 py-3"> <div class="flex items-center gap-2"> <div class="flex-1 h-2 bg-gray-700 rounded-full overflow-hidden max-w-[60px]"> <div class="h-full rounded-full bg-primary"${addAttribute(`width:${pct}%`, "style")}></div> </div> <span class="text-xs text-text-muted">${pct}%</span> </div> </td> <td class="px-4 py-3">${p.total_ftgs}</td> <td class="px-4 py-3"> ${p.delayed_ftgs > 0 ? renderTemplate`<span class="text-danger font-medium">${p.delayed_ftgs}</span>` : renderTemplate`<span class="text-text-muted">0</span>`} </td> <td class="px-4 py-3"> <span${addAttribute(["px-2 py-0.5 rounded-full text-[11px] font-medium", statusBadge(p.status)], "class:list")}> ${p.status.charAt(0).toUpperCase() + p.status.slice(1)} </span> </td> <td class="px-4 py-3"> <div class="flex items-center gap-1"> <a${addAttribute(`/workspace/ftg/projects/${p.id}/`, "href")} class="p-1.5 rounded hover:bg-surface-elevated transition-colors" title="View"> <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg> </a> <a${addAttribute(`/workspace/ftg/projects/${p.id}/edit/`, "href")} class="p-1.5 rounded hover:bg-surface-elevated transition-colors" title="Edit"> <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"></path><path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"></path></svg> </a> <button type="button"${addAttribute(p.id, "data-archive")} class="p-1.5 rounded hover:bg-surface-elevated transition-colors" title="Archive"> <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M21 8v13H3V8M1 3h22v5H1zM10 12h4"></path></svg> </button> </div> </td> </tr>`;
  })) })}`;
}, "C:/Sheet Metal Calculator/src/pages/workspace/ftg/projects/index.astro", void 0);

const $$file = "C:/Sheet Metal Calculator/src/pages/workspace/ftg/projects/index.astro";
const $$url = "/workspace/ftg/projects/";

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  default: $$Index,
  file: $$file,
  prerender,
  url: $$url
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
