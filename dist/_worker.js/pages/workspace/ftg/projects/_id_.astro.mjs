globalThis.process ??= {}; globalThis.process.env ??= {};
import { c as createAstro, a as createComponent, d as renderComponent, r as renderTemplate, h as defineScriptVars, b as addAttribute, m as maybeRenderHead } from '../../../../chunks/astro/server_BaikB3hC.mjs';
import { $ as $$WorkspaceLayout } from '../../../../chunks/WorkspaceLayout_BOv69cEc.mjs';
export { renderers } from '../../../../renderers.mjs';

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
  const projectId = Astro2.params.id;
  const project = await db.prepare(
    `SELECT p.*, c.company_name as customer_name FROM ftg_projects p LEFT JOIN customers c ON p.customer_id = c.id WHERE p.id = ? AND p.company_id = ? AND p.deleted_at IS NULL`
  ).bind(projectId, companyId).first();
  if (!project) return Astro2.redirect("/workspace/ftg/projects/");
  const ftgCounts = await db.prepare(`
  SELECT
    COUNT(*) as total,
    SUM(CASE WHEN status='completed' THEN 1 ELSE 0 END) as completed,
    SUM(CASE WHEN status='in_progress' THEN 1 ELSE 0 END) as running,
    SUM(CASE WHEN status='delayed' THEN 1 ELSE 0 END) as delayed,
    SUM(CASE WHEN priority='critical' THEN 1 ELSE 0 END) as critical
  FROM ftgs WHERE project_id = ? AND deleted_at IS NULL
`).bind(projectId).first();
  const total = ftgCounts?.total || 0;
  const completed = ftgCounts?.completed || 0;
  const running = ftgCounts?.running || 0;
  const delayed = ftgCounts?.delayed || 0;
  const critical = ftgCounts?.critical || 0;
  const readiness = total > 0 ? Math.round(completed / total * 100) : 0;
  let daysToSop = null;
  if (project.sop_date) {
    const diff = new Date(project.sop_date).getTime() - Date.now();
    daysToSop = Math.ceil(diff / (1e3 * 60 * 60 * 24));
  }
  const activeTab = Astro2.url.searchParams.get("tab") || "overview";
  const ftgs = await db.prepare(
    `SELECT f.*, v.name as vendor_name FROM ftgs f LEFT JOIN vendors v ON f.vendor_id = v.id WHERE f.project_id = ? AND f.deleted_at IS NULL ORDER BY f.created_at DESC`
  ).bind(projectId).all();
  const projectVendors = await db.prepare(
    `SELECT v.name, v.status, COUNT(f.id) as ftg_count, SUM(CASE WHEN f.status='completed' THEN 1 ELSE 0 END) as completed, SUM(CASE WHEN f.status='delayed' THEN 1 ELSE 0 END) as delayed FROM vendors v JOIN ftgs f ON f.vendor_id = v.id WHERE f.project_id = ? AND f.deleted_at IS NULL GROUP BY v.id ORDER BY ftg_count DESC`
  ).bind(projectId).all();
  const activities = await db.prepare(
    `SELECT a.*, f.ftg_number FROM ftg_activities a JOIN ftgs f ON f.id = a.ftg_id WHERE f.project_id = ? AND a.deleted_at IS NULL ORDER BY a.created_at DESC LIMIT 20`
  ).bind(projectId).all();
  const documents = await db.prepare(
    `SELECT d.*, ad.activity_id FROM ftg_documents d JOIN ftg_activity_documents ad ON ad.document_id = d.id JOIN ftg_activities a ON a.id = ad.activity_id JOIN ftgs f ON f.id = a.ftg_id WHERE f.project_id = ? AND d.deleted_at IS NULL ORDER BY d.created_at DESC LIMIT 20`
  ).bind(projectId).all();
  const delayedFtgs = await db.prepare(
    `SELECT f.*, v.name as vendor_name FROM ftgs f LEFT JOIN vendors v ON f.vendor_id = v.id WHERE f.project_id = ? AND f.status = 'delayed' AND f.deleted_at IS NULL ORDER BY f.due_date ASC`
  ).bind(projectId).all();
  const categoryDist = await db.prepare(
    `SELECT CASE WHEN title LIKE '%tool%' THEN 'Tool' WHEN title LIKE '%fixture%' THEN 'Fixture' WHEN title LIKE '%gauge%' THEN 'Gauge' ELSE 'Other' END as category, COUNT(*) as c FROM ftgs WHERE project_id = ? AND deleted_at IS NULL GROUP BY category`
  ).bind(projectId).all();
  const vendorDist = await db.prepare(
    `SELECT v.name, COUNT(f.id) as c FROM ftgs f JOIN vendors v ON f.vendor_id = v.id WHERE f.project_id = ? AND f.deleted_at IS NULL GROUP BY v.id ORDER BY c DESC LIMIT 8`
  ).bind(projectId).all();
  const readinessTrend = await db.prepare(
    `SELECT strftime('%Y-%m', updated_at) as month, COUNT(*) as c FROM ftgs WHERE project_id = ? AND status='completed' AND deleted_at IS NULL AND updated_at >= date('now','-6 months') GROUP BY month ORDER BY month`
  ).bind(projectId).all();
  const chartData = { categoryDist: categoryDist.results, vendorDist: vendorDist.results, readinessTrend: readinessTrend.results };
  const tabs = [
    { id: "overview", label: "Overview" },
    { id: "ftgs", label: "FTGs" },
    { id: "vendors", label: "Vendors" },
    { id: "activities", label: "Activities" },
    { id: "documents", label: "Documents" },
    { id: "delays", label: "Delays" }
  ];
  function statusBadge(status) {
    const map = { draft: "bg-gray-500/10 text-gray-400", in_progress: "bg-blue-500/10 text-blue-500", completed: "bg-success/10 text-success", delayed: "bg-danger/10 text-danger", ready_for_dispatch: "bg-purple-500/10 text-purple-400", active: "bg-blue-500/10 text-blue-500", critical: "bg-danger/10 text-danger" };
    return map[status] || "bg-gray-500/10 text-gray-400";
  }
  return renderTemplate`${renderComponent($$result, "WorkspaceLayout", $$WorkspaceLayout, { "title": `${project.name} \u2014 Project`, "user": user }, { "default": async ($$result2) => renderTemplate(_a || (_a = __template([" ", '<div class="space-y-6"> <!-- Header --> <div class="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4"> <div> <div class="flex items-center gap-2 text-sm text-text-muted mb-1"> <a href="/workspace/ftg/projects/" class="hover:text-text">Projects</a> <span>/</span> <span>', '</span> </div> <h1 class="text-2xl font-bold">', '</h1> <div class="flex items-center gap-4 mt-2 text-sm text-text-muted"> ', " ", " ", " </div> </div> <a", ' class="inline-flex items-center gap-2 px-4 py-2 border border-border rounded-lg text-sm hover:bg-surface-card transition-colors"> <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"></path><path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"></path></svg>\nEdit\n</a> </div> <!-- KPI Strip --> <div class="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3"> <div class="bg-surface-card border border-border rounded-xl p-4 text-center"> <div class="relative mx-auto w-14 h-14 mb-2"> <svg class="w-14 h-14 -rotate-90" viewBox="0 0 56 56"> <circle cx="28" cy="28" r="24" fill="none" stroke="currentColor" stroke-width="4" class="text-gray-700"></circle> <circle cx="28" cy="28" r="24" fill="none" stroke="currentColor" stroke-width="4" class="text-primary"', ' stroke-linecap="round"></circle> </svg> <span class="absolute inset-0 flex items-center justify-center text-sm font-bold">', '%</span> </div> <p class="text-[11px] text-text-muted">Readiness</p> </div> ', ' <div class="bg-surface-card border border-border rounded-xl p-4 text-center"> <p', "> ", ' </p> <p class="text-[11px] text-text-muted mt-1">Days to SOP</p> </div> </div> <!-- Tabs --> <div class="border-b border-border"> <nav class="flex gap-1 -mb-px overflow-x-auto"> ', " </nav> </div> <!-- Tab Content --> ", " ", " ", " ", " ", " ", " </div> <script>(function(){", `
    (function() {
      const colors = { primary:'#6366f1', success:'#10b981', warning:'#f59e0b', danger:'#ef4444', blue:'#3b82f6', purple:'#8b5cf6', muted:'#6b7280' };
      const catColors = { Tool: colors.blue, Fixture: colors.warning, Gauge: colors.purple, Other: colors.muted };

      function barChart(id, labels, data, color) {
        const el = document.getElementById(id);
        if (!el || !labels.length) { el && (el.innerHTML = '<p class="text-xs text-center text-gray-500 pt-12">No data yet</p>'); return; }
        const max = Math.max(...data, 1);
        let h = '<div class="flex items-end justify-around h-full px-2 pt-2 pb-6 relative gap-1">';
        labels.forEach((l,i) => {
          const ht = Math.max(4, (data[i]/max)*120);
          h += \`<div class="flex flex-col items-center flex-1"><div style="height:\${ht}px;background:\${typeof color==='string'?color:color[i]}" class="w-full max-w-[32px] rounded-t" title="\${l}: \${data[i]}"></div><span class="text-[9px] text-gray-500 mt-1 truncate max-w-[50px]">\${l}</span></div>\`;
        });
        h += '</div>';
        el.innerHTML = h;
      }

      const rt = chartData.readinessTrend;
      barChart('chart-readiness', rt.map(r=>r.month.slice(5)), rt.map(r=>r.c), colors.success);

      const cd = chartData.categoryDist;
      barChart('chart-category', cd.map(c=>c.category), cd.map(c=>c.c), cd.map(c=>catColors[c.category]||colors.muted));

      const vd = chartData.vendorDist;
      barChart('chart-vendor', vd.map(v=>v.name.slice(0,6)), vd.map(v=>v.c), colors.primary);
    })();
  })();<\/script> `], [" ", '<div class="space-y-6"> <!-- Header --> <div class="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4"> <div> <div class="flex items-center gap-2 text-sm text-text-muted mb-1"> <a href="/workspace/ftg/projects/" class="hover:text-text">Projects</a> <span>/</span> <span>', '</span> </div> <h1 class="text-2xl font-bold">', '</h1> <div class="flex items-center gap-4 mt-2 text-sm text-text-muted"> ', " ", " ", " </div> </div> <a", ' class="inline-flex items-center gap-2 px-4 py-2 border border-border rounded-lg text-sm hover:bg-surface-card transition-colors"> <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"></path><path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"></path></svg>\nEdit\n</a> </div> <!-- KPI Strip --> <div class="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3"> <div class="bg-surface-card border border-border rounded-xl p-4 text-center"> <div class="relative mx-auto w-14 h-14 mb-2"> <svg class="w-14 h-14 -rotate-90" viewBox="0 0 56 56"> <circle cx="28" cy="28" r="24" fill="none" stroke="currentColor" stroke-width="4" class="text-gray-700"></circle> <circle cx="28" cy="28" r="24" fill="none" stroke="currentColor" stroke-width="4" class="text-primary"', ' stroke-linecap="round"></circle> </svg> <span class="absolute inset-0 flex items-center justify-center text-sm font-bold">', '%</span> </div> <p class="text-[11px] text-text-muted">Readiness</p> </div> ', ' <div class="bg-surface-card border border-border rounded-xl p-4 text-center"> <p', "> ", ' </p> <p class="text-[11px] text-text-muted mt-1">Days to SOP</p> </div> </div> <!-- Tabs --> <div class="border-b border-border"> <nav class="flex gap-1 -mb-px overflow-x-auto"> ', " </nav> </div> <!-- Tab Content --> ", " ", " ", " ", " ", " ", " </div> <script>(function(){", `
    (function() {
      const colors = { primary:'#6366f1', success:'#10b981', warning:'#f59e0b', danger:'#ef4444', blue:'#3b82f6', purple:'#8b5cf6', muted:'#6b7280' };
      const catColors = { Tool: colors.blue, Fixture: colors.warning, Gauge: colors.purple, Other: colors.muted };

      function barChart(id, labels, data, color) {
        const el = document.getElementById(id);
        if (!el || !labels.length) { el && (el.innerHTML = '<p class="text-xs text-center text-gray-500 pt-12">No data yet</p>'); return; }
        const max = Math.max(...data, 1);
        let h = '<div class="flex items-end justify-around h-full px-2 pt-2 pb-6 relative gap-1">';
        labels.forEach((l,i) => {
          const ht = Math.max(4, (data[i]/max)*120);
          h += \\\`<div class="flex flex-col items-center flex-1"><div style="height:\\\${ht}px;background:\\\${typeof color==='string'?color:color[i]}" class="w-full max-w-[32px] rounded-t" title="\\\${l}: \\\${data[i]}"></div><span class="text-[9px] text-gray-500 mt-1 truncate max-w-[50px]">\\\${l}</span></div>\\\`;
        });
        h += '</div>';
        el.innerHTML = h;
      }

      const rt = chartData.readinessTrend;
      barChart('chart-readiness', rt.map(r=>r.month.slice(5)), rt.map(r=>r.c), colors.success);

      const cd = chartData.categoryDist;
      barChart('chart-category', cd.map(c=>c.category), cd.map(c=>c.c), cd.map(c=>catColors[c.category]||colors.muted));

      const vd = chartData.vendorDist;
      barChart('chart-vendor', vd.map(v=>v.name.slice(0,6)), vd.map(v=>v.c), colors.primary);
    })();
  })();<\/script> `])), maybeRenderHead(), project.project_code || project.name, project.name, project.customer_name && renderTemplate`<span>Customer: <strong class="text-text">${project.customer_name}</strong></span>`, project.program && renderTemplate`<span>Program: <strong class="text-text">${project.program}</strong></span>`, project.sop_date && renderTemplate`<span>SOP: <strong class="text-text">${project.sop_date}</strong></span>`, addAttribute(`/workspace/ftg/projects/${projectId}/edit/`, "href"), addAttribute(`${readiness * 1.508} 151`, "stroke-dasharray"), readiness, [
    { label: "Total FTGs", value: total, color: "text-text" },
    { label: "Completed", value: completed, color: "text-success" },
    { label: "Running", value: running, color: "text-blue-500" },
    { label: "Delayed", value: delayed, color: "text-danger" },
    { label: "Critical", value: critical, color: "text-danger" }
  ].map((k) => renderTemplate`<div class="bg-surface-card border border-border rounded-xl p-4 text-center"> <p${addAttribute(["text-2xl font-bold", k.color], "class:list")}>${k.value}</p> <p class="text-[11px] text-text-muted mt-1">${k.label}</p> </div>`), addAttribute(["text-2xl font-bold", daysToSop !== null && daysToSop < 0 ? "text-danger" : daysToSop !== null && daysToSop <= 30 ? "text-warning" : "text-text"], "class:list"), daysToSop !== null ? daysToSop < 0 ? `${Math.abs(daysToSop)}d overdue` : daysToSop : "\u2014", tabs.map((tab) => renderTemplate`<a${addAttribute(`/workspace/ftg/projects/${projectId}/?tab=${tab.id}`, "href")}${addAttribute(["px-4 py-2.5 text-sm font-medium border-b-2 transition-colors whitespace-nowrap", activeTab === tab.id ? "border-primary text-primary" : "border-transparent text-text-muted hover:text-text"], "class:list")}> ${tab.label} ${tab.id === "delays" && delayed > 0 && renderTemplate`<span class="ml-1.5 px-1.5 py-0.5 bg-danger/10 text-danger text-[10px] rounded-full">${delayed}</span>`} </a>`), activeTab === "overview" && renderTemplate`<div class="space-y-6"> <!-- Lifecycle Tracker --> ${project.rfq_id && renderTemplate`<div class="bg-surface-card border border-border rounded-xl p-5"> <h3 class="text-sm font-semibold mb-4">Development Lifecycle</h3> <div class="flex items-center gap-2 overflow-x-auto py-2"> ${[
    { label: "RFQ", sublabel: project.rfq_number, done: true, href: `/workspace/rfqs/${project.rfq_id}/` },
    { label: "Won", sublabel: "", done: true },
    { label: "Project", sublabel: project.project_code, done: true },
    { label: "FTGs", sublabel: `${total} items`, done: total > 0 },
    { label: "Vendor Dev", sublabel: `${running} active`, done: running > 0 || completed > 0 },
    { label: "SOP", sublabel: project.sop_date || "\u2014", done: readiness === 100 }
  ].map((step, i) => renderTemplate`<div class="flex items-center gap-2"> ${i > 0 && renderTemplate`<div${addAttribute(["w-8 h-0.5", step.done ? "bg-primary" : "bg-gray-600"], "class:list")}></div>`} <div class="flex flex-col items-center min-w-[70px]"> <div${addAttribute(["w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold", step.done ? "bg-primary text-white" : "bg-gray-700 text-gray-400"], "class:list")}> ${step.done ? "\u2713" : i + 1} </div> ${step.href ? renderTemplate`<a${addAttribute(step.href, "href")} class="text-[11px] font-medium mt-1 text-primary hover:underline">${step.label}</a>` : renderTemplate`<span class="text-[11px] font-medium mt-1">${step.label}</span>`} ${step.sublabel && renderTemplate`<span class="text-[9px] text-text-muted">${step.sublabel}</span>`} </div> </div>`)} </div> </div>`} <div class="grid lg:grid-cols-3 gap-6"> <!-- Readiness Trend --> <div class="bg-surface-card border border-border rounded-xl p-5"> <h3 class="text-sm font-semibold mb-4">Readiness Trend</h3> <div class="h-40" id="chart-readiness"></div> </div> <!-- FTG Category Distribution --> <div class="bg-surface-card border border-border rounded-xl p-5"> <h3 class="text-sm font-semibold mb-4">FTG Category Distribution</h3> <div class="h-40" id="chart-category"></div> </div> <!-- Vendor Distribution --> <div class="bg-surface-card border border-border rounded-xl p-5"> <h3 class="text-sm font-semibold mb-4">Vendor Distribution</h3> <div class="h-40" id="chart-vendor"></div> </div> <!-- Project Info --> <div class="lg:col-span-3 bg-surface-card border border-border rounded-xl p-5"> <h3 class="text-sm font-semibold mb-3">Project Details</h3> <dl class="grid sm:grid-cols-3 gap-4 text-sm"> <div><dt class="text-text-muted">Project Code</dt><dd class="font-medium mt-0.5">${project.project_code || "\u2014"}</dd></div> <div><dt class="text-text-muted">Customer</dt><dd class="font-medium mt-0.5">${project.customer_name || "\u2014"}</dd></div> <div><dt class="text-text-muted">Program</dt><dd class="font-medium mt-0.5">${project.program || "\u2014"}</dd></div> <div><dt class="text-text-muted">SOP Date</dt><dd class="font-medium mt-0.5">${project.sop_date || "\u2014"}</dd></div> <div><dt class="text-text-muted">Status</dt><dd class="mt-0.5"><span${addAttribute(["px-2 py-0.5 rounded-full text-[11px] font-medium", statusBadge(project.status)], "class:list")}>${project.status}</span></dd></div> <div><dt class="text-text-muted">Created</dt><dd class="font-medium mt-0.5">${project.created_at?.slice(0, 10)}</dd></div> </dl> </div> </div> </div>`, activeTab === "ftgs" && renderTemplate`<div class="bg-surface-card border border-border rounded-xl overflow-hidden"> <div class="overflow-x-auto"> <table class="w-full text-sm"> <thead><tr class="border-b border-border text-left"> <th class="px-4 py-3 text-xs font-semibold text-text-muted uppercase">FTG No.</th> <th class="px-4 py-3 text-xs font-semibold text-text-muted uppercase">Title</th> <th class="px-4 py-3 text-xs font-semibold text-text-muted uppercase">Vendor</th> <th class="px-4 py-3 text-xs font-semibold text-text-muted uppercase">Priority</th> <th class="px-4 py-3 text-xs font-semibold text-text-muted uppercase">Due Date</th> <th class="px-4 py-3 text-xs font-semibold text-text-muted uppercase">Status</th> </tr></thead> <tbody class="divide-y divide-border"> ${ftgs.results.length === 0 ? renderTemplate`<tr><td colspan="6" class="px-4 py-12 text-center text-text-muted">No FTGs yet</td></tr>` : ftgs.results.map((f) => renderTemplate`<tr class="hover:bg-surface-card/50"> <td class="px-4 py-3 font-mono text-xs">${f.ftg_number}</td> <td class="px-4 py-3 font-medium">${f.title}</td> <td class="px-4 py-3 text-text-muted">${f.vendor_name || "\u2014"}</td> <td class="px-4 py-3"><span${addAttribute(["px-2 py-0.5 rounded-full text-[11px] font-medium", f.priority === "critical" ? "bg-danger/10 text-danger" : f.priority === "high" ? "bg-warning/10 text-warning" : "bg-gray-500/10 text-gray-400"], "class:list")}>${f.priority}</span></td> <td class="px-4 py-3 text-text-muted">${f.due_date || "\u2014"}</td> <td class="px-4 py-3"><span${addAttribute(["px-2 py-0.5 rounded-full text-[11px] font-medium", statusBadge(f.status)], "class:list")}>${f.status.replace(/_/g, " ")}</span></td> </tr>`)} </tbody> </table> </div> </div>`, activeTab === "vendors" && renderTemplate`<div class="bg-surface-card border border-border rounded-xl overflow-hidden"> <div class="overflow-x-auto"> <table class="w-full text-sm"> <thead><tr class="border-b border-border text-left"> <th class="px-4 py-3 text-xs font-semibold text-text-muted uppercase">Vendor</th> <th class="px-4 py-3 text-xs font-semibold text-text-muted uppercase">FTGs</th> <th class="px-4 py-3 text-xs font-semibold text-text-muted uppercase">Completed</th> <th class="px-4 py-3 text-xs font-semibold text-text-muted uppercase">Delayed</th> <th class="px-4 py-3 text-xs font-semibold text-text-muted uppercase">Performance</th> <th class="px-4 py-3 text-xs font-semibold text-text-muted uppercase">Status</th> </tr></thead> <tbody class="divide-y divide-border"> ${projectVendors.results.length === 0 ? renderTemplate`<tr><td colspan="6" class="px-4 py-12 text-center text-text-muted">No vendors assigned</td></tr>` : projectVendors.results.map((v) => {
    const perf = v.ftg_count > 0 ? Math.round(v.completed / v.ftg_count * 100) : 0;
    return renderTemplate`<tr class="hover:bg-surface-card/50"> <td class="px-4 py-3 font-medium">${v.name}</td> <td class="px-4 py-3">${v.ftg_count}</td> <td class="px-4 py-3 text-success">${v.completed}</td> <td class="px-4 py-3">${v.delayed > 0 ? renderTemplate`<span class="text-danger">${v.delayed}</span>` : "0"}</td> <td class="px-4 py-3"> <div class="flex items-center gap-2"> <div class="flex-1 h-2 bg-gray-700 rounded-full max-w-[60px]"><div class="h-full rounded-full bg-success"${addAttribute(`width:${perf}%`, "style")}></div></div> <span class="text-xs">${perf}%</span> </div> </td> <td class="px-4 py-3"><span${addAttribute(["px-2 py-0.5 rounded-full text-[11px] font-medium", statusBadge(v.status)], "class:list")}>${v.status}</span></td> </tr>`;
  })} </tbody> </table> </div> </div>`, activeTab === "activities" && renderTemplate`<div class="bg-surface-card border border-border rounded-xl divide-y divide-border"> ${activities.results.length === 0 ? renderTemplate`<p class="px-4 py-12 text-center text-text-muted">No activities yet</p>` : activities.results.map((a) => renderTemplate`<div class="px-4 py-3 flex items-start gap-3"> <div${addAttribute(["w-2 h-2 rounded-full mt-2 shrink-0", a.status === "completed" ? "bg-success" : a.status === "pending" ? "bg-gray-500" : "bg-blue-500"], "class:list")}></div> <div class="flex-1 min-w-0"> <p class="text-sm font-medium">${a.title}</p> <p class="text-xs text-text-muted mt-0.5">FTG: ${a.ftg_number} · ${a.type} · ${a.status}</p> </div> <span class="text-xs text-text-muted shrink-0">${a.created_at?.slice(0, 10)}</span> </div>`)} </div>`, activeTab === "documents" && renderTemplate`<div class="bg-surface-card border border-border rounded-xl overflow-hidden"> <div class="overflow-x-auto"> <table class="w-full text-sm"> <thead><tr class="border-b border-border text-left"> <th class="px-4 py-3 text-xs font-semibold text-text-muted uppercase">File Name</th> <th class="px-4 py-3 text-xs font-semibold text-text-muted uppercase">Type</th> <th class="px-4 py-3 text-xs font-semibold text-text-muted uppercase">Size</th> <th class="px-4 py-3 text-xs font-semibold text-text-muted uppercase">Uploaded</th> </tr></thead> <tbody class="divide-y divide-border"> ${documents.results.length === 0 ? renderTemplate`<tr><td colspan="4" class="px-4 py-12 text-center text-text-muted">No documents yet</td></tr>` : documents.results.map((d) => renderTemplate`<tr class="hover:bg-surface-card/50"> <td class="px-4 py-3 font-medium">${d.file_name}</td> <td class="px-4 py-3 text-text-muted uppercase text-xs">${d.file_type.split("/").pop()}</td> <td class="px-4 py-3 text-text-muted">${d.file_size > 1048576 ? (d.file_size / 1048576).toFixed(1) + "MB" : Math.round(d.file_size / 1024) + "KB"}</td> <td class="px-4 py-3 text-text-muted">${d.created_at?.slice(0, 10)}</td> </tr>`)} </tbody> </table> </div> </div>`, activeTab === "delays" && renderTemplate`<div class="bg-surface-card border border-border rounded-xl overflow-hidden"> <div class="overflow-x-auto"> <table class="w-full text-sm"> <thead><tr class="border-b border-border text-left"> <th class="px-4 py-3 text-xs font-semibold text-text-muted uppercase">FTG No.</th> <th class="px-4 py-3 text-xs font-semibold text-text-muted uppercase">Title</th> <th class="px-4 py-3 text-xs font-semibold text-text-muted uppercase">Vendor</th> <th class="px-4 py-3 text-xs font-semibold text-text-muted uppercase">Due Date</th> <th class="px-4 py-3 text-xs font-semibold text-text-muted uppercase">Days Overdue</th> </tr></thead> <tbody class="divide-y divide-border"> ${delayedFtgs.results.length === 0 ? renderTemplate`<tr><td colspan="5" class="px-4 py-12 text-center text-success">No delays — all on track! 🎉</td></tr>` : delayedFtgs.results.map((f) => {
    const overdue = f.due_date ? Math.max(0, Math.ceil((Date.now() - new Date(f.due_date).getTime()) / 864e5)) : null;
    return renderTemplate`<tr class="hover:bg-surface-card/50"> <td class="px-4 py-3 font-mono text-xs">${f.ftg_number}</td> <td class="px-4 py-3 font-medium">${f.title}</td> <td class="px-4 py-3 text-text-muted">${f.vendor_name || "\u2014"}</td> <td class="px-4 py-3 text-text-muted">${f.due_date || "\u2014"}</td> <td class="px-4 py-3"><span class="text-danger font-medium">${overdue !== null ? `${overdue}d` : "\u2014"}</span></td> </tr>`;
  })} </tbody> </table> </div> </div>`, defineScriptVars({ chartData })) })}`;
}, "C:/Sheet Metal Calculator/src/pages/workspace/ftg/projects/[id]/index.astro", void 0);

const $$file = "C:/Sheet Metal Calculator/src/pages/workspace/ftg/projects/[id]/index.astro";
const $$url = "/workspace/ftg/projects/[id]/";

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  default: $$Index,
  file: $$file,
  prerender,
  url: $$url
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
