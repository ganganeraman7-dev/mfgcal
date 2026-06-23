globalThis.process ??= {}; globalThis.process.env ??= {};
import { c as createAstro, a as createComponent, f as renderComponent, r as renderTemplate, m as maybeRenderHead, b as addAttribute, F as Fragment } from '../../../chunks/astro/server_mi8S-P_H.mjs';
import { $ as $$WorkspaceLayout } from '../../../chunks/WorkspaceLayout_Bf7zAoo6.mjs';
/* empty css                                       */
export { renderers } from '../../../renderers.mjs';

const $$Astro = createAstro("https://mfgcal.com");
const prerender = false;
const $$Index = createComponent(async ($$result, $$props, $$slots) => {
  const Astro2 = $$result.createAstro($$Astro, $$props, $$slots);
  Astro2.self = $$Index;
  const user = Astro2.locals.user;
  const can = Astro2.locals.can;
  if (!can("projects", "view")) return Astro2.redirect("/workspace/403");
  const db = Astro2.locals.runtime.env.DB;
  const projectId = Astro2.params.id;
  const tab = Astro2.url.searchParams.get("tab") || "overview";
  const rfqStatusFilter = Astro2.url.searchParams.get("status") || "all";
  const project = await db.prepare("SELECT p.*, c.company_name as customer_name FROM projects p LEFT JOIN customers c ON p.customer_id = c.id WHERE p.id = ? AND p.user_id = ?").bind(projectId, user.id).first();
  if (!project) return Astro2.redirect("/workspace/projects");
  if (Astro2.request.method === "POST") {
    const form = await Astro2.request.formData();
    const action = form.get("action")?.toString();
    if (action === "add_note") {
      const content = form.get("content")?.toString().trim();
      if (content) {
        await db.prepare("INSERT INTO notes (id, user_id, project_id, content) VALUES (?, ?, ?, ?)").bind(crypto.randomUUID(), user.id, projectId, content).run();
        await db.prepare("INSERT INTO activity (id, user_id, type, entity_type, entity_id, description) VALUES (?, ?, 'note_added', 'project', ?, ?)").bind(crypto.randomUUID(), user.id, projectId, `Added note to "${project.name}"`).run();
      }
      return Astro2.redirect(`/workspace/projects/${projectId}?tab=notes`);
    }
    if (action === "update_status") {
      const status = form.get("status")?.toString() || "active";
      await db.prepare("UPDATE projects SET status = ?, updated_at = datetime('now') WHERE id = ? AND user_id = ?").bind(status, projectId, user.id).run();
      return Astro2.redirect(`/workspace/projects/${projectId}`);
    }
    if (action === "delete") {
      await db.prepare("DELETE FROM projects WHERE id = ? AND user_id = ?").bind(projectId, user.id).run();
      return Astro2.redirect("/workspace/projects");
    }
  }
  const rfqs = tab === "overview" || tab === "rfqs" || tab === "activity" ? await db.prepare("SELECT * FROM rfqs WHERE project_id = ? AND user_id = ? ORDER BY created_at DESC").bind(projectId, user.id).all() : null;
  const calculations = tab === "calculations" || tab === "activity" ? await db.prepare("SELECT * FROM saved_calculations WHERE project_id = ? AND user_id = ? ORDER BY created_at DESC").bind(projectId, user.id).all() : null;
  const notes = tab === "notes" ? await db.prepare("SELECT * FROM notes WHERE project_id = ? AND user_id = ? ORDER BY created_at DESC").bind(projectId, user.id).all() : null;
  let overviewData = { totalRfqs: 0, activeRfqs: 0, wonRfqs: 0, lostRfqs: 0, totalValue: 0, activeValue: 0, wonValue: 0, lostValue: 0, winRate: 0, lossRate: 0, avgValue: 0, avgResponseDays: 0, statusCounts: {}, recentRfqs: [], recentActivity: [] };
  if (tab === "overview" && rfqs) {
    const allRfqs = rfqs.results;
    overviewData.totalRfqs = allRfqs.length;
    overviewData.wonRfqs = allRfqs.filter((r) => r.status === "won").length;
    overviewData.lostRfqs = allRfqs.filter((r) => r.status === "lost").length;
    overviewData.activeRfqs = allRfqs.filter((r) => !["won", "lost"].includes(r.status)).length;
    overviewData.totalValue = allRfqs.reduce((s, r) => s + (r.estimated_value || 0), 0);
    overviewData.wonValue = allRfqs.filter((r) => r.status === "won").reduce((s, r) => s + (r.estimated_value || 0), 0);
    overviewData.lostValue = allRfqs.filter((r) => r.status === "lost").reduce((s, r) => s + (r.estimated_value || 0), 0);
    overviewData.activeValue = allRfqs.filter((r) => !["won", "lost"].includes(r.status)).reduce((s, r) => s + (r.estimated_value || 0), 0);
    const decided = overviewData.wonRfqs + overviewData.lostRfqs;
    overviewData.winRate = decided > 0 ? Math.round(overviewData.wonRfqs / decided * 100) : 0;
    overviewData.lossRate = decided > 0 ? Math.round(overviewData.lostRfqs / decided * 100) : 0;
    overviewData.avgValue = overviewData.totalRfqs > 0 ? Math.round(overviewData.totalValue / overviewData.totalRfqs) : 0;
    let totalDays = 0;
    let responded = 0;
    for (const r of allRfqs) {
      const log = await db.prepare("SELECT created_at FROM rfq_status_log WHERE rfq_id = ? AND old_status = 'new' ORDER BY created_at ASC LIMIT 1").bind(r.id).first();
      if (log) {
        totalDays += ((/* @__PURE__ */ new Date(log.created_at + "Z")).getTime() - (/* @__PURE__ */ new Date(r.created_at + "Z")).getTime()) / 864e5;
        responded++;
      }
    }
    overviewData.avgResponseDays = responded > 0 ? Math.round(totalDays / responded) : -1;
    for (const s of ["new", "reviewing", "costing", "quote_ready", "quote_sent", "won", "lost"]) {
      overviewData.statusCounts[s] = allRfqs.filter((r) => r.status === s).length;
    }
    overviewData.recentRfqs = allRfqs.slice(0, 5);
    const projectActs = (await db.prepare("SELECT * FROM activity WHERE entity_type = 'project' AND entity_id = ? AND user_id = ? ORDER BY created_at DESC LIMIT 5").bind(projectId, user.id).all()).results;
    let rfqActs = [];
    for (const r of allRfqs.slice(0, 10)) {
      const res = await db.prepare("SELECT * FROM activity WHERE entity_type = 'rfq' AND entity_id = ? AND user_id = ? ORDER BY created_at DESC LIMIT 3").bind(r.id, user.id).all();
      rfqActs.push(...res.results);
    }
    const calcs = await db.prepare("SELECT id FROM saved_calculations WHERE project_id = ? AND user_id = ? ORDER BY created_at DESC LIMIT 5").bind(projectId, user.id).all();
    let calcActs = [];
    for (const c of calcs.results) {
      const res = await db.prepare("SELECT * FROM activity WHERE entity_type = 'calculation' AND entity_id = ? AND user_id = ? ORDER BY created_at DESC LIMIT 3").bind(c.id, user.id).all();
      calcActs.push(...res.results);
    }
    overviewData.recentActivity = [...projectActs, ...rfqActs, ...calcActs].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 5);
  }
  const activityFilter = tab === "activity" ? Astro2.url.searchParams.get("filter") || "all" : "all";
  let allActivities = [];
  let activityCounts = { all: 0, project: 0, rfq: 0, calculation: 0, customer: 0 };
  let dateGroups = [];
  if (tab === "activity") {
    const rfqList = rfqs?.results || [];
    const calcList = calculations?.results || [];
    Object.fromEntries(rfqList.map((r) => [r.id, r]));
    Object.fromEntries(calcList.map((c) => [c.id, c]));
    const customerMap = {};
    if (project.customer_id && project.customer_name) customerMap[project.customer_id] = project.customer_name;
    for (const r of rfqList) {
      if (r.customer_id && !customerMap[r.customer_id]) {
        const c = await db.prepare("SELECT company_name FROM customers WHERE id = ?").bind(r.customer_id).first();
        if (c) customerMap[r.customer_id] = c.company_name;
      }
    }
    const projectActs = (await db.prepare("SELECT id, type, entity_type, entity_id, description, metadata, created_at FROM activity WHERE entity_type = 'project' AND entity_id = ? AND user_id = ?").bind(projectId, user.id).all()).results.map((a) => ({
      ...a,
      source_type: "project",
      user_name: user.name,
      link: null
    }));
    let rfqActs = [];
    for (const r of rfqList) {
      const res = await db.prepare("SELECT id, type, entity_type, entity_id, description, metadata, created_at FROM activity WHERE entity_type = 'rfq' AND entity_id = ? AND user_id = ?").bind(r.id, user.id).all();
      rfqActs.push(...res.results.map((a) => ({
        ...a,
        source_type: "rfq",
        user_name: user.name,
        rfq_number: r.rfq_number,
        rfq_id: r.id,
        customer_name: customerMap[r.customer_id] || null,
        estimated_value: r.estimated_value,
        link: `/workspace/rfqs/${r.id}`
      })));
    }
    let statusLogActs = [];
    for (const r of rfqList) {
      const res = await db.prepare("SELECT id, old_status, new_status, reason, created_at FROM rfq_status_log WHERE rfq_id = ? AND user_id = ?").bind(r.id, user.id).all();
      statusLogActs.push(...res.results.map((sl) => ({
        id: sl.id,
        type: "status_change",
        entity_type: "rfq",
        entity_id: r.id,
        source_type: "rfq",
        user_name: user.name,
        rfq_number: r.rfq_number,
        rfq_id: r.id,
        customer_name: customerMap[r.customer_id] || null,
        estimated_value: r.estimated_value,
        old_status: sl.old_status,
        new_status: sl.new_status,
        reason: sl.reason,
        created_at: sl.created_at,
        link: `/workspace/rfqs/${r.id}`,
        description: null
      })));
    }
    let calcActs = [];
    for (const c of calcList) {
      const res = await db.prepare("SELECT id, type, entity_type, entity_id, description, metadata, created_at FROM activity WHERE entity_type = 'calculation' AND entity_id = ? AND user_id = ?").bind(c.id, user.id).all();
      calcActs.push(...res.results.map((a) => ({
        ...a,
        source_type: "calculation",
        user_name: user.name,
        calc_name: c.name || c.calculator_type,
        calc_id: c.id,
        link: `/workspace/calculations/${c.id}`
      })));
    }
    let customerActs = [];
    if (project.customer_id) {
      const res = await db.prepare("SELECT id, type, entity_type, entity_id, description, metadata, created_at FROM activity WHERE entity_type = 'customer' AND entity_id = ? AND user_id = ?").bind(project.customer_id, user.id).all();
      customerActs = res.results.map((a) => ({
        ...a,
        source_type: "customer",
        user_name: user.name,
        customer_name: project.customer_name,
        link: `/workspace/customers/${project.customer_id}`
      }));
    }
    activityCounts.project = projectActs.length;
    activityCounts.rfq = rfqActs.length + statusLogActs.length;
    activityCounts.calculation = calcActs.length;
    activityCounts.customer = customerActs.length;
    activityCounts.all = activityCounts.project + activityCounts.rfq + activityCounts.calculation + activityCounts.customer;
    allActivities = [...projectActs, ...rfqActs, ...statusLogActs, ...calcActs, ...customerActs];
    if (activityFilter !== "all") {
      allActivities = allActivities.filter((a) => a.source_type === activityFilter);
    }
    allActivities.sort((a, b) => b.created_at.localeCompare(a.created_at));
    const now = /* @__PURE__ */ new Date();
    const todayStr = now.toISOString().slice(0, 10);
    const yesterday = new Date(now);
    yesterday.setDate(now.getDate() - 1);
    const yesterdayStr = yesterday.toISOString().slice(0, 10);
    const weekAgo = new Date(now);
    weekAgo.setDate(now.getDate() - 7);
    const groupMap = /* @__PURE__ */ new Map();
    for (const a of allActivities) {
      const d = /* @__PURE__ */ new Date(a.created_at + "Z");
      const dateStr = d.toISOString().slice(0, 10);
      let label;
      if (dateStr === todayStr) label = "Today";
      else if (dateStr === yesterdayStr) label = "Yesterday";
      else if (d >= weekAgo) label = "Last 7 Days";
      else label = d.toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "Asia/Kolkata" });
      if (!groupMap.has(label)) groupMap.set(label, []);
      groupMap.get(label).push(a);
    }
    dateGroups = Array.from(groupMap.entries()).map(([label, items]) => ({ label, items }));
  }
  function formatINR(v) {
    if (!v) return null;
    return "\u20B9" + v.toLocaleString("en-IN");
  }
  function statusLabel(s) {
    return s.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
  }
  const tabs = [
    { id: "overview", label: "Overview" },
    { id: "calculations", label: "Calculations" },
    { id: "rfqs", label: "RFQs" },
    { id: "notes", label: "Notes" },
    { id: "activity", label: "Activity" }
  ];
  const statusColors = {
    active: "bg-success/10 text-success",
    completed: "bg-primary/10 text-primary",
    on_hold: "bg-warning/10 text-warning",
    cancelled: "bg-danger/10 text-danger"
  };
  return renderTemplate`${renderComponent($$result, "WorkspaceLayout", $$WorkspaceLayout, { "title": project.name, "user": user, "data-astro-cid-xo46mrjp": true }, { "default": async ($$result2) => renderTemplate` ${maybeRenderHead()}<div class="space-y-6" data-astro-cid-xo46mrjp> <!-- Header --> <div class="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4" data-astro-cid-xo46mrjp> <div data-astro-cid-xo46mrjp> <a href="/workspace/projects" class="text-sm text-text-muted hover:text-primary transition-colors" data-astro-cid-xo46mrjp>← Projects</a> <h1 class="heading-1-workspace mt-1" data-astro-cid-xo46mrjp>${project.name}</h1> <div class="flex items-center gap-3 mt-2" data-astro-cid-xo46mrjp> <span${addAttribute(["text-xs px-2 py-0.5 rounded-full", statusColors[project.status] || statusColors.active], "class:list")} data-astro-cid-xo46mrjp>${project.status}</span> ${project.customer_name && renderTemplate`<span class="text-xs text-text-muted" data-astro-cid-xo46mrjp>${project.customer_name}</span>`} <span class="text-xs text-text-muted" data-astro-cid-xo46mrjp>${(/* @__PURE__ */ new Date(project.created_at + "Z")).toLocaleDateString()}</span> </div> </div> <div class="flex gap-2" data-astro-cid-xo46mrjp> <form method="POST" data-astro-cid-xo46mrjp> <input type="hidden" name="action" value="update_status" data-astro-cid-xo46mrjp> <select name="status" onchange="this.form.submit()" class="px-3 py-2 bg-surface-card border border-border rounded-lg text-xs focus:outline-none focus:border-primary transition-colors" data-astro-cid-xo46mrjp> <option value="active"${addAttribute(project.status === "active", "selected")} data-astro-cid-xo46mrjp>Active</option> <option value="on_hold"${addAttribute(project.status === "on_hold", "selected")} data-astro-cid-xo46mrjp>On Hold</option> <option value="completed"${addAttribute(project.status === "completed", "selected")} data-astro-cid-xo46mrjp>Completed</option> <option value="cancelled"${addAttribute(project.status === "cancelled", "selected")} data-astro-cid-xo46mrjp>Cancelled</option> </select> </form> <form method="POST" onsubmit="return confirm('Delete this project?')" data-astro-cid-xo46mrjp> <input type="hidden" name="action" value="delete" data-astro-cid-xo46mrjp> <button type="submit" class="px-3 py-2 border border-danger/30 text-danger rounded-lg text-xs hover:bg-danger/10 transition-colors" data-astro-cid-xo46mrjp>Delete</button> </form> </div> </div> <!-- Tabs --> <div class="border-b border-border overflow-x-auto" data-astro-cid-xo46mrjp> <nav class="flex gap-0 min-w-max" data-astro-cid-xo46mrjp> ${tabs.map((t) => renderTemplate`<a${addAttribute(`/workspace/projects/${projectId}?tab=${t.id}`, "href")}${addAttribute(["px-4 py-3 text-sm border-b-2 transition-colors whitespace-nowrap", tab === t.id ? "border-primary text-primary font-medium" : "border-transparent text-text-muted hover:text-text"], "class:list")} data-astro-cid-xo46mrjp> ${t.label} </a>`)} </nav> </div> <!-- Tab Content --> ${tab === "overview" && renderTemplate`<div class="space-y-6" data-astro-cid-xo46mrjp>  ${project.description && renderTemplate`<div class="bg-surface-card border border-border rounded-xl p-4" data-astro-cid-xo46mrjp> <p class="text-sm text-text-muted" data-astro-cid-xo46mrjp>${project.description}</p> </div>`}  <div data-astro-cid-xo46mrjp> <h3 class="text-sm font-semibold text-text mb-3" data-astro-cid-xo46mrjp>RFQ Summary</h3> <div class="grid grid-cols-2 lg:grid-cols-4 gap-3" data-astro-cid-xo46mrjp> <a${addAttribute(`/workspace/projects/${projectId}?tab=rfqs&status=all`, "href")} class="bg-surface-card border border-border rounded-xl p-4 kpi-card" data-astro-cid-xo46mrjp> <p class="text-xs text-text-muted" data-astro-cid-xo46mrjp>Total RFQs</p> <p class="text-2xl font-bold text-text mt-1" data-astro-cid-xo46mrjp>${overviewData.totalRfqs}</p> </a> <a${addAttribute(`/workspace/projects/${projectId}?tab=rfqs&status=active`, "href")} class="bg-surface-card border border-border rounded-xl p-4 kpi-card" data-astro-cid-xo46mrjp> <p class="text-xs text-text-muted" data-astro-cid-xo46mrjp>Active</p> <p class="text-2xl font-bold text-blue-400 mt-1" data-astro-cid-xo46mrjp>${overviewData.activeRfqs}</p> </a> <a${addAttribute(`/workspace/projects/${projectId}?tab=rfqs&status=won`, "href")} class="bg-surface-card border border-border rounded-xl p-4 kpi-card" data-astro-cid-xo46mrjp> <p class="text-xs text-text-muted" data-astro-cid-xo46mrjp>Won</p> <p class="text-2xl font-bold text-success mt-1" data-astro-cid-xo46mrjp>${overviewData.wonRfqs}</p> </a> <a${addAttribute(`/workspace/projects/${projectId}?tab=rfqs&status=lost`, "href")} class="bg-surface-card border border-border rounded-xl p-4 kpi-card" data-astro-cid-xo46mrjp> <p class="text-xs text-text-muted" data-astro-cid-xo46mrjp>Lost</p> <p class="text-2xl font-bold text-danger mt-1" data-astro-cid-xo46mrjp>${overviewData.lostRfqs}</p> </a> </div> </div>  <div data-astro-cid-xo46mrjp> <h3 class="text-sm font-semibold text-text mb-3" data-astro-cid-xo46mrjp>Value Summary</h3> <div class="grid grid-cols-2 lg:grid-cols-4 gap-3" data-astro-cid-xo46mrjp> <a${addAttribute(`/workspace/projects/${projectId}?tab=rfqs&status=all`, "href")} class="bg-surface-card border border-border rounded-xl p-4 kpi-card" data-astro-cid-xo46mrjp> <p class="text-xs text-text-muted" data-astro-cid-xo46mrjp>Total RFQ Value</p> <p class="text-lg font-bold text-text mt-1" data-astro-cid-xo46mrjp>${formatINR(overviewData.totalValue) || "\u20B90"}</p> </a> <a${addAttribute(`/workspace/projects/${projectId}?tab=rfqs&status=active`, "href")} class="bg-surface-card border border-border rounded-xl p-4 kpi-card" data-astro-cid-xo46mrjp> <p class="text-xs text-text-muted" data-astro-cid-xo46mrjp>Active Pipeline</p> <p class="text-lg font-bold text-blue-400 mt-1" data-astro-cid-xo46mrjp>${formatINR(overviewData.activeValue) || "\u20B90"}</p> </a> <a${addAttribute(`/workspace/projects/${projectId}?tab=rfqs&status=won`, "href")} class="bg-surface-card border border-border rounded-xl p-4 kpi-card" data-astro-cid-xo46mrjp> <p class="text-xs text-text-muted" data-astro-cid-xo46mrjp>Won Value</p> <p class="text-lg font-bold text-success mt-1" data-astro-cid-xo46mrjp>${formatINR(overviewData.wonValue) || "\u20B90"}</p> </a> <a${addAttribute(`/workspace/projects/${projectId}?tab=rfqs&status=lost`, "href")} class="bg-surface-card border border-border rounded-xl p-4 kpi-card" data-astro-cid-xo46mrjp> <p class="text-xs text-text-muted" data-astro-cid-xo46mrjp>Lost Value</p> <p class="text-lg font-bold text-danger mt-1" data-astro-cid-xo46mrjp>${formatINR(overviewData.lostValue) || "\u20B90"}</p> </a> </div> </div>  <div data-astro-cid-xo46mrjp> <h3 class="text-sm font-semibold text-text mb-3" data-astro-cid-xo46mrjp>Performance</h3> <div class="grid grid-cols-2 lg:grid-cols-4 gap-3" data-astro-cid-xo46mrjp> <div class="bg-surface-card border border-border rounded-xl p-4" data-astro-cid-xo46mrjp> <p class="text-xs text-text-muted" data-astro-cid-xo46mrjp>Win Rate (Closed RFQs)</p> <p class="text-2xl font-bold text-success mt-1" data-astro-cid-xo46mrjp>${overviewData.winRate}%</p> <p class="text-xs text-text-muted mt-0.5" data-astro-cid-xo46mrjp>Won: ${overviewData.wonRfqs}/${overviewData.wonRfqs + overviewData.lostRfqs}</p> </div> <div class="bg-surface-card border border-border rounded-xl p-4" data-astro-cid-xo46mrjp> <p class="text-xs text-text-muted" data-astro-cid-xo46mrjp>Loss Rate (Closed RFQs)</p> <p class="text-2xl font-bold text-danger mt-1" data-astro-cid-xo46mrjp>${overviewData.lossRate}%</p> <p class="text-xs text-text-muted mt-0.5" data-astro-cid-xo46mrjp>Lost: ${overviewData.lostRfqs}/${overviewData.wonRfqs + overviewData.lostRfqs}</p> </div> <div class="bg-surface-card border border-border rounded-xl p-4" data-astro-cid-xo46mrjp> <p class="text-xs text-text-muted" data-astro-cid-xo46mrjp>Avg RFQ Value</p> <p class="text-lg font-bold text-text mt-1" data-astro-cid-xo46mrjp>${formatINR(overviewData.avgValue) || "\u20B90"}</p> </div> <div class="bg-surface-card border border-border rounded-xl p-4" data-astro-cid-xo46mrjp> <p class="text-xs text-text-muted" data-astro-cid-xo46mrjp>Avg Response Time</p> <p class="text-2xl font-bold text-text mt-1" data-astro-cid-xo46mrjp>${overviewData.avgResponseDays >= 0 ? renderTemplate`${renderComponent($$result2, "Fragment", Fragment, { "data-astro-cid-xo46mrjp": true }, { "default": async ($$result3) => renderTemplate`${overviewData.avgResponseDays}<span class="text-sm font-normal text-text-muted ml-1" data-astro-cid-xo46mrjp>days</span>` })}` : renderTemplate`<span class="text-lg text-text-muted" data-astro-cid-xo46mrjp>N/A</span>`}</p> </div> </div> </div>  <div data-astro-cid-xo46mrjp> <h3 class="text-sm font-semibold text-text mb-3" data-astro-cid-xo46mrjp>Status Breakdown</h3> <div class="bg-surface-card border border-border rounded-xl p-4" data-astro-cid-xo46mrjp> <div class="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3" data-astro-cid-xo46mrjp> ${Object.entries(overviewData.statusCounts).map(([status, count]) => renderTemplate`<div class="text-center" data-astro-cid-xo46mrjp> <p class="text-lg font-bold text-text" data-astro-cid-xo46mrjp>${count}</p> <p class="text-xs text-text-muted mt-0.5" data-astro-cid-xo46mrjp>${statusLabel(status)}</p> </div>`)} </div> </div> </div>  <div data-astro-cid-xo46mrjp> <h3 class="text-sm font-semibold text-text mb-3" data-astro-cid-xo46mrjp>Recent RFQs</h3> ${overviewData.recentRfqs.length === 0 ? renderTemplate`<div class="bg-surface-card border border-border rounded-xl p-6 text-center" data-astro-cid-xo46mrjp> <p class="text-sm text-text-muted" data-astro-cid-xo46mrjp>No RFQs linked to this project.</p> </div>` : renderTemplate`<div class="bg-surface-card border border-border rounded-xl overflow-hidden" data-astro-cid-xo46mrjp> <div class="overflow-x-auto" data-astro-cid-xo46mrjp> <table class="w-full text-sm" data-astro-cid-xo46mrjp> <thead data-astro-cid-xo46mrjp><tr class="border-b border-border text-left" data-astro-cid-xo46mrjp> <th class="px-4 py-2.5 text-xs font-medium text-text-muted" data-astro-cid-xo46mrjp>RFQ Number</th> <th class="px-4 py-2.5 text-xs font-medium text-text-muted" data-astro-cid-xo46mrjp>Name</th> <th class="px-4 py-2.5 text-xs font-medium text-text-muted" data-astro-cid-xo46mrjp>Status</th> <th class="px-4 py-2.5 text-xs font-medium text-text-muted" data-astro-cid-xo46mrjp>Value</th> <th class="px-4 py-2.5 text-xs font-medium text-text-muted" data-astro-cid-xo46mrjp>Date</th> </tr></thead> <tbody data-astro-cid-xo46mrjp> ${overviewData.recentRfqs.map((r) => renderTemplate`<tr class="border-b border-border last:border-0 hover:bg-surface-elevated/50" data-astro-cid-xo46mrjp> <td class="px-4 py-2.5" data-astro-cid-xo46mrjp><a${addAttribute(`/workspace/rfqs/${r.id}`, "href")} class="text-primary hover:underline font-medium" data-astro-cid-xo46mrjp>${r.rfq_number}</a></td> <td class="px-4 py-2.5 text-text" data-astro-cid-xo46mrjp>${r.part_name || "-"}</td> <td class="px-4 py-2.5" data-astro-cid-xo46mrjp><span${addAttribute(["text-xs px-2 py-0.5 rounded-full", r.status === "won" ? "bg-success/10 text-success" : r.status === "lost" ? "bg-danger/10 text-danger" : "bg-primary/10 text-primary"], "class:list")} data-astro-cid-xo46mrjp>${statusLabel(r.status)}</span></td> <td class="px-4 py-2.5 text-text" data-astro-cid-xo46mrjp>${formatINR(r.estimated_value) || "-"}</td> <td class="px-4 py-2.5 text-text-muted" data-astro-cid-xo46mrjp>${(/* @__PURE__ */ new Date(r.created_at + "Z")).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" })}</td> </tr>`)} </tbody> </table> </div> </div>`} </div>  <div data-astro-cid-xo46mrjp> <div class="flex items-center justify-between mb-3" data-astro-cid-xo46mrjp> <h3 class="text-sm font-semibold text-text" data-astro-cid-xo46mrjp>Recent Activity</h3> <a${addAttribute(`/workspace/projects/${projectId}?tab=activity`, "href")} class="text-xs text-primary hover:underline" data-astro-cid-xo46mrjp>View Full Activity</a> </div> ${overviewData.recentActivity.length === 0 ? renderTemplate`<div class="bg-surface-card border border-border rounded-xl p-6 text-center" data-astro-cid-xo46mrjp> <p class="text-sm text-text-muted" data-astro-cid-xo46mrjp>No activity recorded yet.</p> </div>` : renderTemplate`<div class="space-y-2" data-astro-cid-xo46mrjp> ${overviewData.recentActivity.map((a) => renderTemplate`<div class="bg-surface-card border border-border rounded-xl p-3.5 flex items-center gap-3" data-astro-cid-xo46mrjp> <div class="w-2 h-2 rounded-full bg-primary flex-shrink-0" data-astro-cid-xo46mrjp></div> <div class="flex-1 min-w-0" data-astro-cid-xo46mrjp> <p class="text-sm text-text truncate" data-astro-cid-xo46mrjp>${a.description}</p> <p class="text-xs text-text-muted mt-0.5" data-astro-cid-xo46mrjp>${(/* @__PURE__ */ new Date(a.created_at + "Z")).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" })}, ${(/* @__PURE__ */ new Date(a.created_at + "Z")).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Kolkata" })}</p> </div> </div>`)} </div>`} </div> </div>`} ${tab === "calculations" && renderTemplate`<div data-astro-cid-xo46mrjp> ${calculations?.results.length === 0 ? renderTemplate`<div class="text-center py-12 bg-surface-card border border-border rounded-xl" data-astro-cid-xo46mrjp> <p class="text-text-muted text-sm" data-astro-cid-xo46mrjp>No calculations linked to this project.</p> <a href="/" class="inline-block mt-3 text-sm text-primary hover:underline" data-astro-cid-xo46mrjp>Go to calculators →</a> </div>` : renderTemplate`<div class="space-y-3" data-astro-cid-xo46mrjp> ${calculations?.results.map((c) => renderTemplate`<div class="bg-surface-card border border-border rounded-xl p-4" data-astro-cid-xo46mrjp> <div class="flex items-center justify-between" data-astro-cid-xo46mrjp> <div data-astro-cid-xo46mrjp> <p class="text-sm font-medium" data-astro-cid-xo46mrjp>${c.name || c.calculator_type}</p> <p class="text-xs text-text-muted mt-0.5" data-astro-cid-xo46mrjp>${c.calculator_type} · ${(/* @__PURE__ */ new Date(c.created_at + "Z")).toLocaleDateString()}</p> </div> <a${addAttribute(`/workspace/calculations/${c.id}`, "href")} class="text-xs text-primary hover:underline" data-astro-cid-xo46mrjp>View</a> </div> </div>`)} </div>`} </div>`} ${tab === "rfqs" && renderTemplate`<div class="space-y-4" data-astro-cid-xo46mrjp>  <div class="flex flex-wrap gap-2" data-astro-cid-xo46mrjp> ${[
    { id: "all", label: "All" },
    { id: "active", label: "Active" },
    { id: "won", label: "Won" },
    { id: "lost", label: "Lost" }
  ].map((f) => renderTemplate`<a${addAttribute(`/workspace/projects/${projectId}?tab=rfqs&status=${f.id}`, "href")}${addAttribute([
    "px-3 py-1.5 rounded-full text-xs font-medium border transition-colors",
    rfqStatusFilter === f.id ? "bg-primary/10 text-primary border-primary/30" : "bg-surface-card text-text-muted border-border hover:border-border-hover"
  ], "class:list")} data-astro-cid-xo46mrjp> ${f.label} </a>`)} </div> ${(() => {
    const filtered = rfqStatusFilter === "all" ? rfqs?.results : rfqStatusFilter === "active" ? rfqs?.results.filter((r) => !["won", "lost"].includes(r.status)) : rfqs?.results.filter((r) => r.status === rfqStatusFilter);
    return filtered?.length === 0 ? renderTemplate`<div class="text-center py-12 bg-surface-card border border-border rounded-xl" data-astro-cid-xo46mrjp> <p class="text-text-muted text-sm" data-astro-cid-xo46mrjp>No RFQs match this filter.</p> <a href="/workspace/rfqs/new" class="inline-block mt-3 text-sm text-primary hover:underline" data-astro-cid-xo46mrjp>Create an RFQ →</a> </div>` : renderTemplate`<div class="space-y-3" data-astro-cid-xo46mrjp> ${filtered?.map((r) => renderTemplate`<a${addAttribute(`/workspace/rfqs/${r.id}`, "href")} class="block bg-surface-card border border-border rounded-xl p-4 hover:border-border-hover transition-colors" data-astro-cid-xo46mrjp> <div class="flex items-center justify-between" data-astro-cid-xo46mrjp> <div data-astro-cid-xo46mrjp> <p class="text-sm font-medium" data-astro-cid-xo46mrjp>${r.rfq_number}</p> <p class="text-xs text-text-muted mt-0.5" data-astro-cid-xo46mrjp>${r.part_name} · ${statusLabel(r.status)}</p> </div> ${r.due_date && renderTemplate`<span class="text-xs text-text-muted" data-astro-cid-xo46mrjp>${new Date(r.due_date).toLocaleDateString()}</span>`} </div> </a>`)} </div>`;
  })()} </div>`} ${tab === "notes" && renderTemplate`<div class="space-y-4" data-astro-cid-xo46mrjp> <form method="POST" class="bg-surface-card border border-border rounded-xl p-4" data-astro-cid-xo46mrjp> <input type="hidden" name="action" value="add_note" data-astro-cid-xo46mrjp> <textarea name="content" rows="3" required placeholder="Add a note..." class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors resize-none mb-3" data-astro-cid-xo46mrjp></textarea> <button type="submit" class="px-4 py-2 bg-primary hover:bg-primary-hover text-white rounded-lg text-xs font-medium transition-colors" data-astro-cid-xo46mrjp>Add Note</button> </form> ${notes?.results.length === 0 ? renderTemplate`<p class="text-center py-8 text-sm text-text-muted" data-astro-cid-xo46mrjp>No notes yet.</p>` : renderTemplate`<div class="space-y-3" data-astro-cid-xo46mrjp> ${notes?.results.map((n) => renderTemplate`<div class="bg-surface-card border border-border rounded-xl p-4" data-astro-cid-xo46mrjp> <p class="text-sm whitespace-pre-wrap" data-astro-cid-xo46mrjp>${n.content}</p> <p class="text-xs text-text-muted mt-2" data-astro-cid-xo46mrjp>${(/* @__PURE__ */ new Date(n.created_at + "Z")).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })} ${(/* @__PURE__ */ new Date(n.created_at + "Z")).toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata" })}</p> </div>`)} </div>`} </div>`} ${tab === "activity" && renderTemplate`<div class="space-y-4" data-astro-cid-xo46mrjp>  ${(() => {
    const activeCats = [activityCounts.project, activityCounts.rfq, activityCounts.calculation, activityCounts.customer].filter((c) => c > 0).length;
    if (activeCats >= 2) {
      return renderTemplate`<div class="flex flex-wrap gap-2" data-astro-cid-xo46mrjp> ${[
        { id: "all", label: "All Activity", count: activityCounts.all },
        { id: "project", label: "Project", count: activityCounts.project },
        { id: "rfq", label: "RFQ", count: activityCounts.rfq },
        { id: "calculation", label: "Calculation", count: activityCounts.calculation },
        { id: "customer", label: "Customer", count: activityCounts.customer }
      ].filter((f) => f.id === "all" || f.count > 0).map((f) => renderTemplate`<a${addAttribute(`/workspace/projects/${projectId}?tab=activity&filter=${f.id}`, "href")}${addAttribute([
        "px-3 py-1.5 rounded-full text-xs font-medium border transition-colors",
        activityFilter === f.id ? "bg-primary/10 text-primary border-primary/30" : "bg-surface-card text-text-muted border-border hover:border-border-hover"
      ], "class:list")} data-astro-cid-xo46mrjp> ${f.label} <span class="ml-1 opacity-70" data-astro-cid-xo46mrjp>${f.count}</span> </a>`)} </div>`;
    } else if (activityCounts.all > 0) {
      return renderTemplate`<p class="text-sm font-medium text-text" data-astro-cid-xo46mrjp>Activity Timeline <span class="text-text-muted" data-astro-cid-xo46mrjp>(${activityCounts.all})</span></p>`;
    }
    return null;
  })()}  ${allActivities.length === 0 ? renderTemplate`<div class="text-center py-16 bg-surface-card border border-border rounded-xl" data-astro-cid-xo46mrjp> <svg class="mx-auto mb-3 w-10 h-10 text-text-muted opacity-40" fill="none" stroke="currentColor" viewBox="0 0 24 24" data-astro-cid-xo46mrjp><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" data-astro-cid-xo46mrjp></path></svg> <p class="text-sm text-text-muted" data-astro-cid-xo46mrjp>No activity recorded yet.</p> <p class="text-xs text-text-muted mt-1" data-astro-cid-xo46mrjp>Activities from RFQs, calculations and project updates will appear here.</p> </div>` : renderTemplate`<div class="space-y-6" data-astro-cid-xo46mrjp> ${dateGroups.map((group) => renderTemplate`<div data-astro-cid-xo46mrjp> <p class="text-xs font-semibold text-text-muted uppercase tracking-wide mb-3 px-1" data-astro-cid-xo46mrjp>${group.label}</p> <div class="space-y-2" data-astro-cid-xo46mrjp> ${group.items.map((a) => renderTemplate`<div class="flex gap-3 bg-surface-card border border-border rounded-xl p-3.5" data-astro-cid-xo46mrjp>  <div${addAttribute([
    "w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0",
    a.type === "status_change" && a.new_status === "won" ? "bg-success/10" : a.type === "status_change" && a.new_status === "lost" ? "bg-danger/10" : a.type === "status_change" ? "bg-blue-500/10" : a.type === "won" ? "bg-success/10" : a.type === "lost" ? "bg-danger/10" : a.type === "quote_sent" ? "bg-purple-500/10" : a.type === "created" ? "bg-primary/10" : a.type === "note_added" ? "bg-warning/10" : a.source_type === "calculation" ? "bg-success/10" : a.source_type === "customer" ? "bg-purple-500/10" : "bg-primary/10"
  ], "class:list")} data-astro-cid-xo46mrjp> ${a.type === "status_change" && a.new_status === "won" && renderTemplate`<svg class="w-4 h-4 text-success" fill="none" stroke="currentColor" viewBox="0 0 24 24" data-astro-cid-xo46mrjp><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" data-astro-cid-xo46mrjp></path></svg>`} ${a.type === "status_change" && a.new_status === "lost" && renderTemplate`<svg class="w-4 h-4 text-danger" fill="none" stroke="currentColor" viewBox="0 0 24 24" data-astro-cid-xo46mrjp><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2m7-2a9 9 0 11-18 0 9 9 0 0118 0z" data-astro-cid-xo46mrjp></path></svg>`} ${a.type === "status_change" && !["won", "lost"].includes(a.new_status) && renderTemplate`<svg class="w-4 h-4 text-blue-400" fill="none" stroke="currentColor" viewBox="0 0 24 24" data-astro-cid-xo46mrjp><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 16V4m0 0L3 8m4-4l4 4m6 0v12m0 0l4-4m-4 4l-4-4" data-astro-cid-xo46mrjp></path></svg>`} ${a.type === "won" && renderTemplate`<svg class="w-4 h-4 text-success" fill="none" stroke="currentColor" viewBox="0 0 24 24" data-astro-cid-xo46mrjp><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" data-astro-cid-xo46mrjp></path></svg>`} ${a.type === "lost" && renderTemplate`<svg class="w-4 h-4 text-danger" fill="none" stroke="currentColor" viewBox="0 0 24 24" data-astro-cid-xo46mrjp><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2m7-2a9 9 0 11-18 0 9 9 0 0118 0z" data-astro-cid-xo46mrjp></path></svg>`} ${a.type === "quote_sent" && renderTemplate`<svg class="w-4 h-4 text-purple-400" fill="none" stroke="currentColor" viewBox="0 0 24 24" data-astro-cid-xo46mrjp><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" data-astro-cid-xo46mrjp></path></svg>`} ${a.type === "created" && renderTemplate`<svg class="w-4 h-4 text-primary" fill="none" stroke="currentColor" viewBox="0 0 24 24" data-astro-cid-xo46mrjp><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4" data-astro-cid-xo46mrjp></path></svg>`} ${a.type === "note_added" && renderTemplate`<svg class="w-4 h-4 text-warning" fill="none" stroke="currentColor" viewBox="0 0 24 24" data-astro-cid-xo46mrjp><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" data-astro-cid-xo46mrjp></path></svg>`} ${!["status_change", "won", "lost", "quote_sent", "created", "note_added"].includes(a.type) && a.source_type === "calculation" && renderTemplate`<svg class="w-4 h-4 text-success" fill="none" stroke="currentColor" viewBox="0 0 24 24" data-astro-cid-xo46mrjp><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 7h6m0 10v-3m-3 3h.01M9 17h.01M9 14h.01M12 14h.01M15 11h.01M12 11h.01M9 11h.01M7 21h10a2 2 0 002-2V5a2 2 0 00-2-2H7a2 2 0 00-2 2v14a2 2 0 002 2z" data-astro-cid-xo46mrjp></path></svg>`} ${!["status_change", "won", "lost", "quote_sent", "created", "note_added"].includes(a.type) && a.source_type === "customer" && renderTemplate`<svg class="w-4 h-4 text-purple-400" fill="none" stroke="currentColor" viewBox="0 0 24 24" data-astro-cid-xo46mrjp><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" data-astro-cid-xo46mrjp></path></svg>`} ${!["status_change", "won", "lost", "quote_sent", "created", "note_added"].includes(a.type) && !["calculation", "customer"].includes(a.source_type) && a.source_type === "rfq" && renderTemplate`<svg class="w-4 h-4 text-primary" fill="none" stroke="currentColor" viewBox="0 0 24 24" data-astro-cid-xo46mrjp><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" data-astro-cid-xo46mrjp></path></svg>`} ${!["status_change", "won", "lost", "quote_sent", "created", "note_added"].includes(a.type) && a.source_type === "project" && renderTemplate`<svg class="w-4 h-4 text-primary" fill="none" stroke="currentColor" viewBox="0 0 24 24" data-astro-cid-xo46mrjp><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z" data-astro-cid-xo46mrjp></path></svg>`} </div>  <div class="flex-1 min-w-0" data-astro-cid-xo46mrjp>  ${a.rfq_number && a.link && renderTemplate`<a${addAttribute(a.link, "href")} class="text-xs font-semibold text-primary hover:underline" data-astro-cid-xo46mrjp>${a.rfq_number}</a>`} ${a.calc_name && a.link && !a.rfq_number && renderTemplate`<a${addAttribute(a.link, "href")} class="text-xs font-semibold text-primary hover:underline" data-astro-cid-xo46mrjp>${a.calc_name}</a>`} ${a.source_type === "customer" && a.link && !a.rfq_number && renderTemplate`<a${addAttribute(a.link, "href")} class="text-xs font-semibold text-primary hover:underline" data-astro-cid-xo46mrjp>${a.customer_name}</a>`}  <p class="text-sm font-medium text-text mt-0.5" data-astro-cid-xo46mrjp> ${a.type === "status_change" && a.new_status === "won" ? "Won" : a.type === "status_change" && a.new_status === "lost" ? "Lost" : a.type === "status_change" ? "Status Changed" : a.type === "won" ? "Won" : a.type === "lost" ? "Lost" : a.type === "quote_sent" ? "Quote Sent" : a.type === "created" ? "Created" : a.type === "note_added" ? "Note Added" : a.type?.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()) || "Activity"} </p>  ${a.type === "status_change" && a.old_status && renderTemplate`<p class="text-xs text-text-muted mt-0.5" data-astro-cid-xo46mrjp> <span class="inline-flex items-center gap-1" data-astro-cid-xo46mrjp> ${statusLabel(a.old_status)} <span class="text-text-muted" data-astro-cid-xo46mrjp>→</span> ${statusLabel(a.new_status)} </span> </p>`}  ${a.description && a.type !== "status_change" && renderTemplate`<p class="text-xs text-text-muted mt-0.5" data-astro-cid-xo46mrjp>${a.description}</p>`}  ${(a.type === "won" || a.type === "lost" || a.type === "status_change" && ["won", "lost"].includes(a.new_status)) && renderTemplate`<div class="flex flex-wrap gap-x-3 gap-y-0.5 mt-1" data-astro-cid-xo46mrjp> ${a.estimated_value && renderTemplate`<span class="text-xs text-text-muted" data-astro-cid-xo46mrjp>Value: ${formatINR(a.estimated_value)}</span>`} ${a.customer_name && renderTemplate`<span class="text-xs text-text-muted" data-astro-cid-xo46mrjp>Customer: ${a.customer_name}</span>`} </div>`}  ${a.type === "quote_sent" && a.estimated_value && renderTemplate`<span class="text-xs text-text-muted mt-0.5 block" data-astro-cid-xo46mrjp>Quote Value: ${formatINR(a.estimated_value)}</span>`}  <p class="text-xs text-text-muted mt-1.5" data-astro-cid-xo46mrjp>
By ${a.user_name} · ${(/* @__PURE__ */ new Date(a.created_at + "Z")).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric" })}, ${(/* @__PURE__ */ new Date(a.created_at + "Z")).toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "2-digit", hour12: true })} </p> </div> </div>`)} </div> </div>`)} </div>`} </div>`} </div> ` })} `;
}, "C:/Sheet Metal Calculator/src/pages/workspace/projects/[id]/index.astro", void 0);

const $$file = "C:/Sheet Metal Calculator/src/pages/workspace/projects/[id]/index.astro";
const $$url = "/workspace/projects/[id]/";

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  default: $$Index,
  file: $$file,
  prerender,
  url: $$url
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
