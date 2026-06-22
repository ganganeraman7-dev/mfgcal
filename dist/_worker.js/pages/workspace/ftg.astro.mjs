globalThis.process ??= {}; globalThis.process.env ??= {};
import { c as createAstro, a as createComponent, d as renderComponent, r as renderTemplate, h as defineScriptVars, b as addAttribute, m as maybeRenderHead } from '../../chunks/astro/server_BaikB3hC.mjs';
import { $ as $$WorkspaceLayout } from '../../chunks/WorkspaceLayout_BOv69cEc.mjs';
export { renderers } from '../../renderers.mjs';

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
  const url = Astro2.url;
  const yearFilter = url.searchParams.get("year") || "";
  const customerFilter = url.searchParams.get("customer") || "";
  const projectFilter = url.searchParams.get("project") || "";
  const vendorFilter = url.searchParams.get("vendor") || "";
  let whereProject = "p.company_id = ?";
  let whereFtg = "f.company_id = ?";
  const paramsProject = [companyId];
  const paramsFtg = [companyId];
  if (yearFilter) {
    whereProject += ` AND strftime('%Y', p.created_at) = ?`;
    whereFtg += ` AND strftime('%Y', f.created_at) = ?`;
    paramsProject.push(yearFilter);
    paramsFtg.push(yearFilter);
  }
  if (projectFilter) {
    whereFtg += ` AND f.project_id = ?`;
    paramsFtg.push(projectFilter);
  }
  if (vendorFilter) {
    whereFtg += ` AND f.vendor_id = ?`;
    paramsFtg.push(vendorFilter);
  }
  const [years, customers, projects, vendors] = await Promise.all([
    db.prepare("SELECT DISTINCT strftime('%Y', created_at) as y FROM ftg_projects WHERE company_id = ? ORDER BY y DESC").bind(companyId).all(),
    db.prepare("SELECT id, company_name FROM customers WHERE company_id = ? ORDER BY company_name").bind(companyId).all(),
    db.prepare("SELECT id, name FROM ftg_projects WHERE company_id = ? ORDER BY name").bind(companyId).all(),
    db.prepare("SELECT id, name FROM vendors WHERE company_id = ? ORDER BY name").bind(companyId).all()
  ]);
  const [totalProjects, runningProjects, completedProjects, delayedProjects] = await Promise.all([
    db.prepare(`SELECT COUNT(*) as c FROM ftg_projects p WHERE ${whereProject}`).bind(...paramsProject).first(),
    db.prepare(`SELECT COUNT(*) as c FROM ftg_projects p WHERE ${whereProject} AND p.status = 'active'`).bind(...paramsProject).first(),
    db.prepare(`SELECT COUNT(*) as c FROM ftg_projects p WHERE ${whereProject} AND p.status = 'completed'`).bind(...paramsProject).first(),
    db.prepare(`SELECT COUNT(*) as c FROM ftg_projects p WHERE ${whereProject} AND p.status = 'delayed'`).bind(...paramsProject).first()
  ]);
  const [totalFtgs, totalTools, totalFixtures, totalGauges] = await Promise.all([
    db.prepare(`SELECT COUNT(*) as c FROM ftgs f WHERE ${whereFtg}`).bind(...paramsFtg).first(),
    db.prepare(`SELECT COUNT(*) as c FROM ftgs f WHERE ${whereFtg} AND f.title LIKE '%tool%'`).bind(...paramsFtg).first(),
    db.prepare(`SELECT COUNT(*) as c FROM ftgs f WHERE ${whereFtg} AND f.title LIKE '%fixture%'`).bind(...paramsFtg).first(),
    db.prepare(`SELECT COUNT(*) as c FROM ftgs f WHERE ${whereFtg} AND f.title LIKE '%gauge%'`).bind(...paramsFtg).first()
  ]);
  const [runningFtgs, completedFtgs, delayedFtgs, readyDispatch] = await Promise.all([
    db.prepare(`SELECT COUNT(*) as c FROM ftgs f WHERE ${whereFtg} AND f.status = 'in_progress'`).bind(...paramsFtg).first(),
    db.prepare(`SELECT COUNT(*) as c FROM ftgs f WHERE ${whereFtg} AND f.status = 'completed'`).bind(...paramsFtg).first(),
    db.prepare(`SELECT COUNT(*) as c FROM ftgs f WHERE ${whereFtg} AND f.status = 'delayed'`).bind(...paramsFtg).first(),
    db.prepare(`SELECT COUNT(*) as c FROM ftgs f WHERE ${whereFtg} AND f.status = 'ready_for_dispatch'`).bind(...paramsFtg).first()
  ]);
  const [totalVendors, activeVendors, delayedVendors, criticalVendors] = await Promise.all([
    db.prepare("SELECT COUNT(*) as c FROM vendors WHERE company_id = ?").bind(companyId).first(),
    db.prepare("SELECT COUNT(*) as c FROM vendors WHERE company_id = ? AND status = 'active'").bind(companyId).first(),
    db.prepare("SELECT COUNT(*) as c FROM vendors WHERE company_id = ? AND status = 'delayed'").bind(companyId).first(),
    db.prepare("SELECT COUNT(*) as c FROM vendors WHERE company_id = ? AND status = 'critical'").bind(companyId).first()
  ]);
  const ftgStatusDist = await db.prepare(`SELECT status, COUNT(*) as c FROM ftgs WHERE company_id = ? GROUP BY status`).bind(companyId).all();
  const completionTrend = await db.prepare(`SELECT strftime('%Y-%m', updated_at) as month, COUNT(*) as c FROM ftgs WHERE company_id = ? AND status = 'completed' AND updated_at >= date('now', '-6 months') GROUP BY month ORDER BY month`).bind(companyId).all();
  const delayTrend = await db.prepare(`SELECT strftime('%Y-%m', updated_at) as month, COUNT(*) as c FROM ftgs WHERE company_id = ? AND status = 'delayed' AND updated_at >= date('now', '-6 months') GROUP BY month ORDER BY month`).bind(companyId).all();
  const vendorPerf = await db.prepare(`SELECT v.name, COUNT(f.id) as total, SUM(CASE WHEN f.status='completed' THEN 1 ELSE 0 END) as completed, SUM(CASE WHEN f.status='delayed' THEN 1 ELSE 0 END) as delayed FROM vendors v LEFT JOIN ftgs f ON f.vendor_id = v.id WHERE v.company_id = ? GROUP BY v.id ORDER BY total DESC LIMIT 10`).bind(companyId).all();
  const kpiSections = [
    {
      title: "Projects",
      cards: [
        { label: "Total Projects", value: totalProjects?.c || 0, color: "primary", href: "/workspace/ftg/projects/" },
        { label: "Running", value: runningProjects?.c || 0, color: "blue-500", href: "/workspace/ftg/projects/?status=active" },
        { label: "Completed", value: completedProjects?.c || 0, color: "success", href: "/workspace/ftg/projects/?status=completed" },
        { label: "Delayed", value: delayedProjects?.c || 0, color: "danger", href: "/workspace/ftg/projects/?status=delayed" }
      ]
    },
    {
      title: "FTGs",
      cards: [
        { label: "Total FTGs", value: totalFtgs?.c || 0, color: "primary", href: "/workspace/ftg/ftgs/" },
        { label: "Total Tools", value: totalTools?.c || 0, color: "blue-500", href: "/workspace/ftg/ftgs/?type=tool" },
        { label: "Total Fixtures", value: totalFixtures?.c || 0, color: "warning", href: "/workspace/ftg/ftgs/?type=fixture" },
        { label: "Total Gauges", value: totalGauges?.c || 0, color: "purple-500", href: "/workspace/ftg/ftgs/?type=gauge" }
      ]
    },
    {
      title: "Progress",
      cards: [
        { label: "Running FTGs", value: runningFtgs?.c || 0, color: "blue-500", href: "/workspace/ftg/ftgs/?status=in_progress" },
        { label: "Completed FTGs", value: completedFtgs?.c || 0, color: "success", href: "/workspace/ftg/ftgs/?status=completed" },
        { label: "Delayed FTGs", value: delayedFtgs?.c || 0, color: "danger", href: "/workspace/ftg/ftgs/?status=delayed" },
        { label: "Ready For Dispatch", value: readyDispatch?.c || 0, color: "success", href: "/workspace/ftg/ftgs/?status=ready_for_dispatch" }
      ]
    },
    {
      title: "Vendors",
      cards: [
        { label: "Total Vendors", value: totalVendors?.c || 0, color: "primary", href: "/workspace/ftg/vendors/" },
        { label: "Active", value: activeVendors?.c || 0, color: "success", href: "/workspace/ftg/vendors/?status=active" },
        { label: "Delayed", value: delayedVendors?.c || 0, color: "warning", href: "/workspace/ftg/vendors/?status=delayed" },
        { label: "Critical", value: criticalVendors?.c || 0, color: "danger", href: "/workspace/ftg/vendors/?status=critical" }
      ]
    }
  ];
  const chartData = {
    statusDist: ftgStatusDist.results || [],
    completionTrend: completionTrend.results || [],
    delayTrend: delayTrend.results || [],
    vendorPerf: vendorPerf.results || []
  };
  return renderTemplate`${renderComponent($$result, "WorkspaceLayout", $$WorkspaceLayout, { "title": "FTG Dashboard", "user": user }, { "default": async ($$result2) => renderTemplate(_a || (_a = __template([" ", '<div class="space-y-6"> <!-- Header --> <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"> <div> <h1 class="text-2xl font-bold">FTG Development Portal</h1> <p class="text-text-muted text-sm mt-1">Track tools, fixtures & gauges across projects and vendors.</p> </div> </div> <!-- Filters --> <form method="get" class="flex flex-wrap gap-3 items-end"> <div class="flex flex-col gap-1"> <label class="text-[11px] text-text-muted font-medium uppercase tracking-wider">Year</label> <select name="year" class="bg-surface-card border border-border rounded-lg px-3 py-2 text-sm min-w-[100px]"> <option value="">All Years</option> ', ' </select> </div> <div class="flex flex-col gap-1"> <label class="text-[11px] text-text-muted font-medium uppercase tracking-wider">Customer</label> <select name="customer" class="bg-surface-card border border-border rounded-lg px-3 py-2 text-sm min-w-[140px]"> <option value="">All Customers</option> ', ' </select> </div> <div class="flex flex-col gap-1"> <label class="text-[11px] text-text-muted font-medium uppercase tracking-wider">Project</label> <select name="project" class="bg-surface-card border border-border rounded-lg px-3 py-2 text-sm min-w-[140px]"> <option value="">All Projects</option> ', ' </select> </div> <div class="flex flex-col gap-1"> <label class="text-[11px] text-text-muted font-medium uppercase tracking-wider">Vendor</label> <select name="vendor" class="bg-surface-card border border-border rounded-lg px-3 py-2 text-sm min-w-[140px]"> <option value="">All Vendors</option> ', ' </select> </div> <button type="submit" class="px-4 py-2 bg-primary text-white rounded-lg text-sm font-medium hover:bg-primary/90 transition-colors">Apply</button> <a href="/workspace/ftg/" class="px-4 py-2 border border-border rounded-lg text-sm text-text-muted hover:text-text hover:bg-surface-card transition-colors">Reset</a> </form> <!-- KPI Sections --> ', ' <!-- Charts --> <div class="grid lg:grid-cols-2 gap-6"> <!-- Project Readiness Trend --> <div class="bg-surface-card border border-border rounded-xl p-5"> <h3 class="text-sm font-semibold mb-4">Project Readiness Trend</h3> <div class="h-52" id="chart-readiness"></div> </div> <!-- FTG Status Distribution --> <div class="bg-surface-card border border-border rounded-xl p-5"> <h3 class="text-sm font-semibold mb-4">FTG Status Distribution</h3> <div class="h-48" id="chart-status"></div> </div> <!-- Vendor Performance --> <div class="bg-surface-card border border-border rounded-xl p-5"> <h3 class="text-sm font-semibold mb-4">Vendor Performance</h3> <div class="h-52" id="chart-vendor"></div> </div> <!-- Delay Trend --> <div class="bg-surface-card border border-border rounded-xl p-5"> <h3 class="text-sm font-semibold mb-4">Delay Trend</h3> <div class="h-52" id="chart-delay"></div> </div> </div> </div> <script>(function(){', `
    (function() {
      const colors = { primary: '#6366f1', success: '#10b981', warning: '#f59e0b', danger: '#ef4444', muted: '#6b7280', blue: '#3b82f6' };

      function drawBarChart(containerId, labels, datasets) {
        const el = document.getElementById(containerId);
        if (!el || labels.length === 0) { el && (el.innerHTML = '<p class="text-xs text-center text-gray-500 pt-16">No data yet</p>'); return; }
        const max = Math.max(...datasets.flatMap(d => d.data), 1);
        const barWidth = Math.min(40, Math.floor((el.clientWidth - 40) / labels.length) - 8);
        let html = '<div class="flex items-end justify-around gap-1 px-2 pt-2" style="height:calc(100% - 24px)">';
        labels.forEach((label, i) => {
          html += '<div class="flex flex-col items-center gap-1 flex-1">';
          datasets.forEach(ds => {
            const h = Math.max(2, (ds.data[i] / max) * 140);
            html += \`<div style="height:\${h}px;width:\${barWidth}px;background:\${ds.color}" class="rounded-t transition-all" title="\${ds.label}: \${ds.data[i]}"></div>\`;
          });
          html += '</div>';
        });
        html += '</div>';
        html += '<div class="flex justify-around px-2 mt-1">';
        labels.forEach(label => {
          html += \`<span class="text-[10px] text-gray-500 truncate max-w-[60px] flex-1 text-center">\${label}</span>\`;
        });
        html += '</div>';
        });
        html += '</div>';
        el.innerHTML = html;
      }

      function drawDonut(containerId, items) {
        const el = document.getElementById(containerId);
        if (!el || items.length === 0) { el && (el.innerHTML = '<p class="text-xs text-center text-gray-500 pt-16">No data yet</p>'); return; }
        const total = items.reduce((s, i) => s + i.value, 0) || 1;
        const statusColors = { draft: colors.muted, in_progress: colors.blue, completed: colors.success, delayed: colors.danger, ready_for_dispatch: '#8b5cf6', cancelled: '#6b7280' };
        let html = '<div class="flex items-center gap-4 h-full">';
        // Simple horizontal bar representation
        html += '<div class="flex-1 space-y-2">';
        items.forEach(item => {
          const pct = Math.round((item.value / total) * 100);
          const color = statusColors[item.status] || colors.muted;
          const label = item.status.replace(/_/g, ' ').replace(/\\b\\w/g, c => c.toUpperCase());
          html += \`<div class="flex items-center gap-2"><div class="flex-1 h-6 bg-gray-800 rounded overflow-hidden"><div class="h-full rounded" style="width:\${pct}%;background:\${color}"></div></div><span class="text-[11px] min-w-[80px]">\${label} (\${item.value})</span></div>\`;
        });
        html += '</div></div>';
        el.innerHTML = html;
      }

      // Project Readiness Trend (completion over months)
      const trend = chartData.completionTrend;
      drawBarChart('chart-readiness', trend.map(t => t.month.slice(5)), [{ label: 'Completed', data: trend.map(t => t.c), color: colors.success }]);

      // FTG Status Distribution
      drawDonut('chart-status', chartData.statusDist);

      // Vendor Performance
      const vp = chartData.vendorPerf;
      drawBarChart('chart-vendor', vp.map(v => v.name.slice(0, 8)), [
        { label: 'Completed', data: vp.map(v => v.completed || 0), color: colors.success },
        { label: 'Delayed', data: vp.map(v => v.delayed || 0), color: colors.danger },
      ]);

      // Delay Trend
      const dt = chartData.delayTrend;
      drawBarChart('chart-delay', dt.map(t => t.month.slice(5)), [{ label: 'Delayed', data: dt.map(t => t.c), color: colors.danger }]);
    })();
  })();<\/script> `], [" ", '<div class="space-y-6"> <!-- Header --> <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"> <div> <h1 class="text-2xl font-bold">FTG Development Portal</h1> <p class="text-text-muted text-sm mt-1">Track tools, fixtures & gauges across projects and vendors.</p> </div> </div> <!-- Filters --> <form method="get" class="flex flex-wrap gap-3 items-end"> <div class="flex flex-col gap-1"> <label class="text-[11px] text-text-muted font-medium uppercase tracking-wider">Year</label> <select name="year" class="bg-surface-card border border-border rounded-lg px-3 py-2 text-sm min-w-[100px]"> <option value="">All Years</option> ', ' </select> </div> <div class="flex flex-col gap-1"> <label class="text-[11px] text-text-muted font-medium uppercase tracking-wider">Customer</label> <select name="customer" class="bg-surface-card border border-border rounded-lg px-3 py-2 text-sm min-w-[140px]"> <option value="">All Customers</option> ', ' </select> </div> <div class="flex flex-col gap-1"> <label class="text-[11px] text-text-muted font-medium uppercase tracking-wider">Project</label> <select name="project" class="bg-surface-card border border-border rounded-lg px-3 py-2 text-sm min-w-[140px]"> <option value="">All Projects</option> ', ' </select> </div> <div class="flex flex-col gap-1"> <label class="text-[11px] text-text-muted font-medium uppercase tracking-wider">Vendor</label> <select name="vendor" class="bg-surface-card border border-border rounded-lg px-3 py-2 text-sm min-w-[140px]"> <option value="">All Vendors</option> ', ' </select> </div> <button type="submit" class="px-4 py-2 bg-primary text-white rounded-lg text-sm font-medium hover:bg-primary/90 transition-colors">Apply</button> <a href="/workspace/ftg/" class="px-4 py-2 border border-border rounded-lg text-sm text-text-muted hover:text-text hover:bg-surface-card transition-colors">Reset</a> </form> <!-- KPI Sections --> ', ' <!-- Charts --> <div class="grid lg:grid-cols-2 gap-6"> <!-- Project Readiness Trend --> <div class="bg-surface-card border border-border rounded-xl p-5"> <h3 class="text-sm font-semibold mb-4">Project Readiness Trend</h3> <div class="h-52" id="chart-readiness"></div> </div> <!-- FTG Status Distribution --> <div class="bg-surface-card border border-border rounded-xl p-5"> <h3 class="text-sm font-semibold mb-4">FTG Status Distribution</h3> <div class="h-48" id="chart-status"></div> </div> <!-- Vendor Performance --> <div class="bg-surface-card border border-border rounded-xl p-5"> <h3 class="text-sm font-semibold mb-4">Vendor Performance</h3> <div class="h-52" id="chart-vendor"></div> </div> <!-- Delay Trend --> <div class="bg-surface-card border border-border rounded-xl p-5"> <h3 class="text-sm font-semibold mb-4">Delay Trend</h3> <div class="h-52" id="chart-delay"></div> </div> </div> </div> <script>(function(){', `
    (function() {
      const colors = { primary: '#6366f1', success: '#10b981', warning: '#f59e0b', danger: '#ef4444', muted: '#6b7280', blue: '#3b82f6' };

      function drawBarChart(containerId, labels, datasets) {
        const el = document.getElementById(containerId);
        if (!el || labels.length === 0) { el && (el.innerHTML = '<p class="text-xs text-center text-gray-500 pt-16">No data yet</p>'); return; }
        const max = Math.max(...datasets.flatMap(d => d.data), 1);
        const barWidth = Math.min(40, Math.floor((el.clientWidth - 40) / labels.length) - 8);
        let html = '<div class="flex items-end justify-around gap-1 px-2 pt-2" style="height:calc(100% - 24px)">';
        labels.forEach((label, i) => {
          html += '<div class="flex flex-col items-center gap-1 flex-1">';
          datasets.forEach(ds => {
            const h = Math.max(2, (ds.data[i] / max) * 140);
            html += \\\`<div style="height:\\\${h}px;width:\\\${barWidth}px;background:\\\${ds.color}" class="rounded-t transition-all" title="\\\${ds.label}: \\\${ds.data[i]}"></div>\\\`;
          });
          html += '</div>';
        });
        html += '</div>';
        html += '<div class="flex justify-around px-2 mt-1">';
        labels.forEach(label => {
          html += \\\`<span class="text-[10px] text-gray-500 truncate max-w-[60px] flex-1 text-center">\\\${label}</span>\\\`;
        });
        html += '</div>';
        });
        html += '</div>';
        el.innerHTML = html;
      }

      function drawDonut(containerId, items) {
        const el = document.getElementById(containerId);
        if (!el || items.length === 0) { el && (el.innerHTML = '<p class="text-xs text-center text-gray-500 pt-16">No data yet</p>'); return; }
        const total = items.reduce((s, i) => s + i.value, 0) || 1;
        const statusColors = { draft: colors.muted, in_progress: colors.blue, completed: colors.success, delayed: colors.danger, ready_for_dispatch: '#8b5cf6', cancelled: '#6b7280' };
        let html = '<div class="flex items-center gap-4 h-full">';
        // Simple horizontal bar representation
        html += '<div class="flex-1 space-y-2">';
        items.forEach(item => {
          const pct = Math.round((item.value / total) * 100);
          const color = statusColors[item.status] || colors.muted;
          const label = item.status.replace(/_/g, ' ').replace(/\\\\b\\\\w/g, c => c.toUpperCase());
          html += \\\`<div class="flex items-center gap-2"><div class="flex-1 h-6 bg-gray-800 rounded overflow-hidden"><div class="h-full rounded" style="width:\\\${pct}%;background:\\\${color}"></div></div><span class="text-[11px] min-w-[80px]">\\\${label} (\\\${item.value})</span></div>\\\`;
        });
        html += '</div></div>';
        el.innerHTML = html;
      }

      // Project Readiness Trend (completion over months)
      const trend = chartData.completionTrend;
      drawBarChart('chart-readiness', trend.map(t => t.month.slice(5)), [{ label: 'Completed', data: trend.map(t => t.c), color: colors.success }]);

      // FTG Status Distribution
      drawDonut('chart-status', chartData.statusDist);

      // Vendor Performance
      const vp = chartData.vendorPerf;
      drawBarChart('chart-vendor', vp.map(v => v.name.slice(0, 8)), [
        { label: 'Completed', data: vp.map(v => v.completed || 0), color: colors.success },
        { label: 'Delayed', data: vp.map(v => v.delayed || 0), color: colors.danger },
      ]);

      // Delay Trend
      const dt = chartData.delayTrend;
      drawBarChart('chart-delay', dt.map(t => t.month.slice(5)), [{ label: 'Delayed', data: dt.map(t => t.c), color: colors.danger }]);
    })();
  })();<\/script> `])), maybeRenderHead(), years.results.map((y) => renderTemplate`<option${addAttribute(y.y, "value")}${addAttribute(yearFilter === y.y, "selected")}>${y.y}</option>`), customers.results.map((c) => renderTemplate`<option${addAttribute(c.id, "value")}${addAttribute(customerFilter === c.id, "selected")}>${c.company_name}</option>`), projects.results.map((p) => renderTemplate`<option${addAttribute(p.id, "value")}${addAttribute(projectFilter === p.id, "selected")}>${p.name}</option>`), vendors.results.map((v) => renderTemplate`<option${addAttribute(v.id, "value")}${addAttribute(vendorFilter === v.id, "selected")}>${v.name}</option>`), kpiSections.map((section) => renderTemplate`<div> <h2 class="text-sm font-semibold text-text-muted uppercase tracking-wider mb-3">${section.title}</h2> <div class="grid grid-cols-2 sm:grid-cols-4 gap-3"> ${section.cards.map((card) => renderTemplate`<a${addAttribute(card.href, "href")} class="bg-surface-card border border-border rounded-xl p-4 hover:border-primary/50 hover:-translate-y-0.5 hover:shadow-lg transition-all duration-200 block"> <p class="text-2xl font-bold">${card.value}</p> <p class="text-xs text-text-muted mt-1">${card.label}</p> </a>`)} </div> </div>`), defineScriptVars({ chartData })) })}`;
}, "C:/Sheet Metal Calculator/src/pages/workspace/ftg/index.astro", void 0);

const $$file = "C:/Sheet Metal Calculator/src/pages/workspace/ftg/index.astro";
const $$url = "/workspace/ftg/";

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  default: $$Index,
  file: $$file,
  prerender,
  url: $$url
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
