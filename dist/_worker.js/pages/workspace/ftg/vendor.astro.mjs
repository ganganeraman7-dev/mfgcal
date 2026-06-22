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
  const vendorId = user.vendor_id;
  if (!vendorId) return Astro2.redirect("/workspace/ftg/");
  const tab = Astro2.url.searchParams.get("tab") || "dashboard";
  const kpis = await db.prepare(`
  SELECT
    COUNT(*) as total,
    SUM(CASE WHEN status='completed' THEN 1 ELSE 0 END) as completed,
    SUM(CASE WHEN status='in_progress' THEN 1 ELSE 0 END) as running,
    SUM(CASE WHEN status='delayed' THEN 1 ELSE 0 END) as delayed
  FROM ftgs WHERE vendor_id = ? AND deleted_at IS NULL
`).bind(vendorId).first();
  const total = kpis?.total || 0;
  const completed = kpis?.completed || 0;
  const running = kpis?.running || 0;
  const delayed = kpis?.delayed || 0;
  const onTime = total > 0 ? Math.round((total - delayed) / total * 100) : 100;
  const avgDelayRow = await db.prepare(`
  SELECT AVG(julianday('now') - julianday(due_date)) as avg_delay
  FROM ftgs WHERE vendor_id = ? AND status = 'delayed' AND due_date IS NOT NULL AND deleted_at IS NULL
`).bind(vendorId).first();
  const avgDelay = Math.round(avgDelayRow?.avg_delay || 0);
  const completionRate = total > 0 ? Math.round(completed / total * 100) : 0;
  const vendorScore = Math.round(onTime * 0.7 + completionRate * 0.3);
  const projects = await db.prepare(`
  SELECT DISTINCT p.id, p.name, p.project_code, p.status,
    (SELECT COUNT(*) FROM ftgs f WHERE f.project_id = p.id AND f.vendor_id = ?) as ftg_count
  FROM ftg_projects p
  JOIN ftgs f ON f.project_id = p.id
  WHERE f.vendor_id = ? AND f.deleted_at IS NULL AND p.deleted_at IS NULL
  ORDER BY p.created_at DESC
`).bind(vendorId, vendorId).all();
  const ftgs = await db.prepare(`
  SELECT f.*, p.name as project_name FROM ftgs f
  LEFT JOIN ftg_projects p ON p.id = f.project_id
  WHERE f.vendor_id = ? AND f.deleted_at IS NULL
  ORDER BY f.created_at DESC
`).bind(vendorId).all();
  const activities = await db.prepare(`
  SELECT a.*, f.ftg_number, f.title as ftg_title FROM ftg_activities a
  JOIN ftgs f ON f.id = a.ftg_id
  WHERE f.vendor_id = ? AND a.deleted_at IS NULL
  ORDER BY a.updated_at DESC LIMIT 20
`).bind(vendorId).all();
  const documents = await db.prepare(`
  SELECT d.* FROM ftg_documents d
  WHERE d.ftg_id IN (SELECT id FROM ftgs WHERE vendor_id = ? AND deleted_at IS NULL) AND d.deleted_at IS NULL
  ORDER BY d.created_at DESC LIMIT 20
`).bind(vendorId).all();
  function statusBadge(s) {
    const m = { active: "bg-blue-500/10 text-blue-500", in_progress: "bg-blue-500/10 text-blue-500", completed: "bg-success/10 text-success", delayed: "bg-danger/10 text-danger", draft: "bg-gray-500/10 text-gray-400" };
    return m[s] || "bg-gray-500/10 text-gray-400";
  }
  const tabs = [
    { id: "dashboard", label: "Dashboard" },
    { id: "projects", label: "Projects" },
    { id: "ftgs", label: "FTGs" },
    { id: "activities", label: "Activities" },
    { id: "documents", label: "Documents" }
  ];
  return renderTemplate`${renderComponent($$result, "WorkspaceLayout", $$WorkspaceLayout, { "title": "Vendor Portal", "user": user }, { "default": async ($$result2) => renderTemplate` ${maybeRenderHead()}<div class="space-y-5"> <div> <h1 class="text-2xl font-bold">Vendor Portal</h1> <p class="text-text-muted text-sm mt-1">Your assigned projects and FTGs</p> </div> <!-- KPI Strip --> <div class="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3"> ${[
    { label: "Assigned FTGs", value: total, color: "text-text" },
    { label: "Completed", value: completed, color: "text-success" },
    { label: "Running", value: running, color: "text-blue-500" },
    { label: "Delayed", value: delayed, color: "text-danger" },
    { label: "Avg Delay", value: `${avgDelay}d`, color: avgDelay > 0 ? "text-danger" : "text-success" },
    { label: "On Time %", value: `${onTime}%`, color: onTime >= 80 ? "text-success" : "text-warning" },
    { label: "Vendor Score", value: vendorScore, color: vendorScore >= 70 ? "text-success" : vendorScore >= 50 ? "text-warning" : "text-danger" }
  ].map((k) => renderTemplate`<div class="bg-surface-card border border-border rounded-xl p-4 text-center"> <p${addAttribute(["text-xl font-bold", k.color], "class:list")}>${k.value}</p> <p class="text-[11px] text-text-muted mt-1">${k.label}</p> </div>`)} </div> <!-- Tabs --> <div class="border-b border-border"> <nav class="flex gap-1 -mb-px overflow-x-auto"> ${tabs.map((t) => renderTemplate`<a${addAttribute(`/workspace/ftg/vendor/?tab=${t.id}`, "href")}${addAttribute(["px-4 py-2.5 text-sm font-medium border-b-2 transition-colors whitespace-nowrap", tab === t.id ? "border-primary text-primary" : "border-transparent text-text-muted hover:text-text"], "class:list")}> ${t.label} </a>`)} </nav> </div> <!-- Dashboard --> ${tab === "dashboard" && renderTemplate`<div class="grid lg:grid-cols-2 gap-6"> <div class="bg-surface-card border border-border rounded-xl p-5"> <h3 class="text-sm font-semibold mb-3">Recent Activity</h3> <div class="space-y-2"> ${activities.results.slice(0, 8).map((a) => renderTemplate`<div class="flex items-center gap-2 text-sm"> <div${addAttribute(["w-2 h-2 rounded-full shrink-0", a.status === "completed" ? "bg-success" : "bg-blue-500"], "class:list")}></div> <span class="truncate flex-1">${a.title}</span> <span class="text-xs text-text-muted shrink-0">${a.ftg_number}</span> </div>`)} ${activities.results.length === 0 && renderTemplate`<p class="text-sm text-text-muted">No activities yet</p>`} </div> </div> <div class="bg-surface-card border border-border rounded-xl p-5"> <h3 class="text-sm font-semibold mb-3">FTG Status</h3> <div class="space-y-3"> ${[{ label: "Completed", val: completed, color: "bg-emerald-500" }, { label: "Running", val: running, color: "bg-blue-500" }, { label: "Delayed", val: delayed, color: "bg-red-500" }].map((s) => renderTemplate`<div> <div class="flex justify-between text-xs mb-1"><span>${s.label}</span><span>${s.val}/${total}</span></div> <div class="h-2 bg-gray-700 rounded-full"><div${addAttribute(`h-full rounded-full ${s.color}`, "class")}${addAttribute(`width:${total ? Math.round(s.val / total * 100) : 0}%`, "style")}></div></div> </div>`)} </div> </div> </div>`} <!-- Projects --> ${tab === "projects" && renderTemplate`<div class="bg-surface-card border border-border rounded-xl overflow-hidden"> <table class="w-full text-sm"> <thead><tr class="border-b border-border text-left"> <th class="px-4 py-3 text-xs font-semibold text-text-muted uppercase">Code</th> <th class="px-4 py-3 text-xs font-semibold text-text-muted uppercase">Project</th> <th class="px-4 py-3 text-xs font-semibold text-text-muted uppercase">FTGs</th> <th class="px-4 py-3 text-xs font-semibold text-text-muted uppercase">Status</th> </tr></thead> <tbody class="divide-y divide-border"> ${projects.results.length === 0 ? renderTemplate`<tr><td colspan="4" class="px-4 py-12 text-center text-text-muted">No assigned projects</td></tr>` : projects.results.map((p) => renderTemplate`<tr class="hover:bg-surface-card/50"> <td class="px-4 py-3 font-mono text-xs">${p.project_code || "\u2014"}</td> <td class="px-4 py-3 font-medium">${p.name}</td> <td class="px-4 py-3">${p.ftg_count}</td> <td class="px-4 py-3"><span${addAttribute(["px-2 py-0.5 rounded-full text-[11px] font-medium", statusBadge(p.status)], "class:list")}>${p.status}</span></td> </tr>`)} </tbody> </table> </div>`} <!-- FTGs --> ${tab === "ftgs" && renderTemplate`<div class="bg-surface-card border border-border rounded-xl overflow-hidden"> <table class="w-full text-sm"> <thead><tr class="border-b border-border text-left"> <th class="px-4 py-3 text-xs font-semibold text-text-muted uppercase">FTG No.</th> <th class="px-4 py-3 text-xs font-semibold text-text-muted uppercase">Title</th> <th class="px-4 py-3 text-xs font-semibold text-text-muted uppercase">Project</th> <th class="px-4 py-3 text-xs font-semibold text-text-muted uppercase">Due Date</th> <th class="px-4 py-3 text-xs font-semibold text-text-muted uppercase">Status</th> </tr></thead> <tbody class="divide-y divide-border"> ${ftgs.results.length === 0 ? renderTemplate`<tr><td colspan="5" class="px-4 py-12 text-center text-text-muted">No assigned FTGs</td></tr>` : ftgs.results.map((f) => renderTemplate`<tr class="hover:bg-surface-card/50"> <td class="px-4 py-3"><a${addAttribute(`/workspace/ftg/ftgs/${f.id}/`, "href")} class="font-mono text-xs text-primary hover:underline">${f.ftg_number}</a></td> <td class="px-4 py-3 font-medium">${f.title}</td> <td class="px-4 py-3 text-text-muted">${f.project_name || "\u2014"}</td> <td class="px-4 py-3 text-text-muted">${f.due_date || "\u2014"}</td> <td class="px-4 py-3"><span${addAttribute(["px-2 py-0.5 rounded-full text-[11px] font-medium", statusBadge(f.status)], "class:list")}>${f.status.replace(/_/g, " ")}</span></td> </tr>`)} </tbody> </table> </div>`} <!-- Activities --> ${tab === "activities" && renderTemplate`<div class="bg-surface-card border border-border rounded-xl divide-y divide-border"> ${activities.results.length === 0 ? renderTemplate`<p class="px-4 py-12 text-center text-text-muted">No activities</p>` : activities.results.map((a) => renderTemplate`<div class="px-4 py-3 flex items-center gap-3"> <div${addAttribute(["w-2 h-2 rounded-full shrink-0", a.status === "completed" ? "bg-success" : a.status === "in_progress" ? "bg-blue-500" : "bg-gray-500"], "class:list")}></div> <div class="flex-1 min-w-0"> <p class="text-sm font-medium truncate">${a.title}</p> <p class="text-xs text-text-muted">${a.ftg_number} — ${a.ftg_title}</p> </div> <span${addAttribute(["px-2 py-0.5 rounded-full text-[10px] font-medium shrink-0", statusBadge(a.status)], "class:list")}>${a.status.replace(/_/g, " ")}</span> </div>`)} </div>`} <!-- Documents --> ${tab === "documents" && renderTemplate`<div class="bg-surface-card border border-border rounded-xl overflow-hidden"> <table class="w-full text-sm"> <thead><tr class="border-b border-border text-left"> <th class="px-4 py-3 text-xs font-semibold text-text-muted uppercase">File Name</th> <th class="px-4 py-3 text-xs font-semibold text-text-muted uppercase">Size</th> <th class="px-4 py-3 text-xs font-semibold text-text-muted uppercase">Date</th> </tr></thead> <tbody class="divide-y divide-border"> ${documents.results.length === 0 ? renderTemplate`<tr><td colspan="3" class="px-4 py-12 text-center text-text-muted">No documents</td></tr>` : documents.results.map((d) => renderTemplate`<tr class="hover:bg-surface-card/50"> <td class="px-4 py-3 font-medium">${d.file_name}</td> <td class="px-4 py-3 text-text-muted">${d.file_size > 1048576 ? (d.file_size / 1048576).toFixed(1) + "MB" : Math.round(d.file_size / 1024) + "KB"}</td> <td class="px-4 py-3 text-text-muted">${d.created_at?.slice(0, 10)}</td> </tr>`)} </tbody> </table> </div>`} </div> ` })}`;
}, "C:/Sheet Metal Calculator/src/pages/workspace/ftg/vendor/index.astro", void 0);

const $$file = "C:/Sheet Metal Calculator/src/pages/workspace/ftg/vendor/index.astro";
const $$url = "/workspace/ftg/vendor/";

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  default: $$Index,
  file: $$file,
  prerender,
  url: $$url
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
