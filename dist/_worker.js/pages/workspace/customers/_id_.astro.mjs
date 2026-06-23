globalThis.process ??= {}; globalThis.process.env ??= {};
import { c as createAstro, a as createComponent, f as renderComponent, r as renderTemplate, m as maybeRenderHead, b as addAttribute, h as defineScriptVars } from '../../../chunks/astro/server_mi8S-P_H.mjs';
import { $ as $$WorkspaceLayout } from '../../../chunks/WorkspaceLayout_Bf7zAoo6.mjs';
import { f as formatCurrency, a as formatCompactCurrency } from '../../../chunks/currency_vK3dncls.mjs';
import { t as todayIST, a as addDays } from '../../../chunks/rfq-filters_CDccfxI4.mjs';
export { renderers } from '../../../renderers.mjs';

var __freeze = Object.freeze;
var __defProp = Object.defineProperty;
var __template = (cooked, raw) => __freeze(__defProp(cooked, "raw", { value: __freeze(raw || cooked.slice()) }));
var _a, _b;
const $$Astro = createAstro("https://mfgcal.com");
const prerender = false;
const $$Index = createComponent(async ($$result, $$props, $$slots) => {
  const Astro2 = $$result.createAstro($$Astro, $$props, $$slots);
  Astro2.self = $$Index;
  const user = Astro2.locals.user;
  const can = Astro2.locals.can;
  if (!can("customers", "view")) return Astro2.redirect("/workspace/403");
  const db = Astro2.locals.runtime.env.DB;
  const customerId = Astro2.params.id;
  const customer = await db.prepare("SELECT * FROM customers WHERE id = ? AND user_id = ?").bind(customerId, user.id).first();
  if (!customer) {
    return Astro2.redirect("/workspace/customers");
  }
  const settings = await db.prepare("SELECT default_currency FROM user_settings WHERE user_id = ?").bind(user.id).first();
  const defaultCurrency = settings?.default_currency || "INR";
  const today = todayIST();
  const endOfWeek = addDays(today, 7);
  const rfqs = await db.prepare("SELECT * FROM rfqs WHERE customer_id = ? AND user_id = ? ORDER BY created_at DESC").bind(customerId, user.id).all();
  const allRfqs = rfqs.results || [];
  let totalRfqs = allRfqs.length, openRfqs = 0, wonRfqs = 0, lostRfqs = 0;
  let totalValue = 0, wonValue = 0, pipelineValue = 0;
  let overdueCount = 0, overdueValue = 0, dueWeekCount = 0, dueWeekValue = 0;
  let firstRfqDate = null, lastRfqDate = null;
  for (const r of allRfqs) {
    const val = Number(r.estimated_value) || 0;
    totalValue += val;
    if (r.status === "won") {
      wonRfqs++;
      wonValue += val;
    } else if (r.status === "lost") {
      lostRfqs++;
    } else {
      openRfqs++;
      pipelineValue += val;
      if (r.due_date && r.due_date < today) {
        overdueCount++;
        overdueValue += val;
      } else if (r.due_date && r.due_date >= today && r.due_date <= endOfWeek) {
        dueWeekCount++;
        dueWeekValue += val;
      }
    }
    if (!firstRfqDate || r.created_at < firstRfqDate) firstRfqDate = r.created_at;
    if (!lastRfqDate || r.created_at > lastRfqDate) lastRfqDate = r.created_at;
  }
  const winRate = wonRfqs + lostRfqs > 0 ? Math.round(wonRfqs / (wonRfqs + lostRfqs) * 100) : 0;
  const lastRfqDateStr = lastRfqDate?.slice(0, 10) || null;
  const daysSinceLastRfq = lastRfqDateStr ? Math.floor(((/* @__PURE__ */ new Date(today + "T00:00:00Z")).getTime() - (/* @__PURE__ */ new Date(lastRfqDateStr + "T00:00:00Z")).getTime()) / 864e5) : null;
  let healthLabel = "New", healthColor = "bg-gray-400", healthTextColor = "text-text-muted";
  if (daysSinceLastRfq !== null) {
    if (daysSinceLastRfq <= 30) {
      healthLabel = "Active";
      healthColor = "bg-success";
      healthTextColor = "text-success";
    } else if (daysSinceLastRfq <= 90) {
      healthLabel = "Cooling";
      healthColor = "bg-warning";
      healthTextColor = "text-warning";
    } else {
      healthLabel = "Dormant";
      healthColor = "bg-danger";
      healthTextColor = "text-danger";
    }
  }
  const firstDate = firstRfqDate ? new Date(firstRfqDate) : null;
  const months = firstDate ? Math.max(1, Math.ceil((Date.now() - firstDate.getTime()) / (30 * 864e5))) : 1;
  const avgRfqsPerMonth = totalRfqs > 0 ? (totalRfqs / months).toFixed(1) : "0";
  const avgRfqValue = totalRfqs > 0 ? Math.round(totalValue / totalRfqs) : 0;
  const monthlyData = [];
  for (let i = 11; i >= 0; i--) {
    const d = new Date(Date.now() + 5.5 * 36e5);
    d.setMonth(d.getMonth() - i);
    const ym = d.toISOString().slice(0, 7);
    const shortLabel = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][d.getMonth()] || "";
    let count = 0, value = 0, wc = 0, lc = 0, pv = 0;
    for (const r of allRfqs) {
      if (r.created_at?.slice(0, 7) === ym) {
        count++;
        value += Number(r.estimated_value) || 0;
        if (r.status === "won") wc++;
        if (r.status === "lost") lc++;
        if (!["won", "lost"].includes(r.status)) pv += Number(r.estimated_value) || 0;
      }
    }
    monthlyData.push({ month: shortLabel, rfqCount: count, rfqValue: value, wonCount: wc, lostCount: lc, pipelineVal: pv });
  }
  const insights = [];
  if (overdueCount > 0) insights.push({ type: "warning", text: `${overdueCount} overdue RFQ${overdueCount > 1 ? "s" : ""} worth ${formatCurrency(overdueValue, defaultCurrency)}` });
  if (daysSinceLastRfq !== null && daysSinceLastRfq > 30) insights.push({ type: "warning", text: `No RFQ received in ${daysSinceLastRfq} days` });
  if (wonValue > 0) insights.push({ type: "success", text: `Generated ${formatCurrency(wonValue, defaultCurrency)} in won business` });
  if (pipelineValue > 0) insights.push({ type: "success", text: `Active pipeline worth ${formatCurrency(pipelineValue, defaultCurrency)}` });
  const recentMonths = monthlyData.slice(-3);
  const olderMonths = monthlyData.slice(-6, -3);
  const recentWins = recentMonths.reduce((a, m) => a + m.wonCount, 0);
  const recentTotal = recentMonths.reduce((a, m) => a + m.wonCount + m.lostCount, 0);
  const olderWins = olderMonths.reduce((a, m) => a + m.wonCount, 0);
  const olderTotal = olderMonths.reduce((a, m) => a + m.wonCount + m.lostCount, 0);
  if (recentTotal >= 2 && olderTotal >= 2) {
    const recentRate = Math.round(recentWins / recentTotal * 100);
    const olderRate = Math.round(olderWins / olderTotal * 100);
    if (recentRate < olderRate - 10) insights.push({ type: "warning", text: `Win rate declined from ${olderRate}% to ${recentRate}%` });
    else if (recentRate > olderRate + 10) insights.push({ type: "success", text: `Win rate improved from ${olderRate}% to ${recentRate}%` });
  }
  const recentVol = recentMonths.reduce((a, m) => a + m.rfqCount, 0);
  const olderVol = olderMonths.reduce((a, m) => a + m.rfqCount, 0);
  if (olderVol > 0 && recentVol > olderVol * 1.2) insights.push({ type: "success", text: `RFQ volume increased ${Math.round((recentVol - olderVol) / olderVol * 100)}% this quarter` });
  else if (olderVol > 0 && recentVol < olderVol * 0.6) insights.push({ type: "warning", text: `RFQ volume dropped ${Math.round((olderVol - recentVol) / olderVol * 100)}% this quarter` });
  let projects = [];
  try {
    const projResult = await db.prepare("SELECT p.*, (SELECT COUNT(*) FROM rfqs WHERE project_id = p.id) as rfq_count FROM projects WHERE customer_id = ? AND user_id = ? ORDER BY created_at DESC").bind(customerId, user.id).all();
    projects = projResult.results || [];
  } catch (_) {
    projects = [];
  }
  let activities = [];
  try {
    const actResult = await db.prepare("SELECT * FROM activity WHERE user_id = ? AND entity_type = 'customer' AND entity_id = ? ORDER BY created_at DESC LIMIT 20").bind(user.id, customerId).all();
    activities = actResult.results || [];
  } catch (_) {
  }
  function formatDate(d) {
    if (!d) return "\u2014";
    return (/* @__PURE__ */ new Date(d.slice(0, 10) + "T00:00:00Z")).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
  }
  function statusBadge(status) {
    const colors = { new: "bg-blue-500/10 text-blue-400", reviewing: "bg-purple-500/10 text-purple-400", costing: "bg-amber-500/10 text-amber-400", quoted: "bg-cyan-500/10 text-cyan-400", negotiation: "bg-orange-500/10 text-orange-400", won: "bg-success/10 text-success", lost: "bg-danger/10 text-danger", follow_up: "bg-indigo-500/10 text-indigo-400" };
    return colors[status] || "bg-gray-500/10 text-gray-400";
  }
  const analyticsRfqs = allRfqs.map((r) => ({
    date: r.created_at?.slice(0, 10) || "",
    value: Number(r.estimated_value) || 0,
    status: r.status || "",
    currency: r.currency_code || defaultCurrency
  }));
  return renderTemplate`${renderComponent($$result, "WorkspaceLayout", $$WorkspaceLayout, { "title": `${customer.company_name}`, "user": user }, { "default": async ($$result2) => renderTemplate` ${maybeRenderHead()}<div class="space-y-8"> <!-- Back Link --> <a href="/workspace/customers" class="inline-flex items-center gap-1.5 text-sm text-text-muted hover:text-primary transition-colors"> <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M15 19l-7-7 7-7"></path></svg>
Back to Customers
</a> <!-- SECTION 1: Customer Header --> <div class="bg-surface-card border border-border rounded-xl p-6"> <div class="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4"> <div> <div class="flex items-center gap-3 mb-2"> <h1 class="text-xl font-bold">${customer.company_name}</h1> <span${addAttribute(`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium ${healthColor}/10 ${healthTextColor}`, "class")}> <span${addAttribute(`w-2 h-2 rounded-full ${healthColor}`, "class")}></span> ${healthLabel} </span> </div> <div class="space-y-1 text-sm text-text-muted"> ${customer.contact_person && renderTemplate`<p>👤 ${customer.contact_person}</p>`} ${customer.email && renderTemplate`<p>✉️ ${customer.email}</p>`} ${customer.phone && renderTemplate`<p>📞 ${customer.phone}</p>`} </div> </div> <div class="flex flex-wrap gap-2"> <a${addAttribute(`/workspace/rfqs/new?customer_id=${customer.id}`, "href")} class="inline-flex items-center gap-1.5 px-3.5 py-2 bg-primary hover:bg-primary-hover text-white rounded-lg text-sm font-medium transition-colors"> <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M12 5v14M5 12h14"></path></svg>
Create RFQ
</a> <a${addAttribute(`/workspace/projects/new?customer_id=${customer.id}`, "href")} class="inline-flex items-center gap-1.5 px-3.5 py-2 border border-border hover:bg-surface-elevated rounded-lg text-sm font-medium transition-colors"> <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z"></path></svg>
Create Project
</a> </div> </div> </div> <!-- SECTION 2: Overview KPIs --> <div class="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3"> <a${addAttribute(`/workspace/rfqs?customer=${customerId}`, "href")} class="bg-surface-card border border-border rounded-lg p-3 text-center cursor-pointer hover:border-primary/50 hover:bg-surface-elevated transition-colors focus:outline-none focus:ring-2 focus:ring-primary/30 min-h-[44px]"> <p class="text-lg font-bold">${totalRfqs}</p><p class="text-xs text-text-muted">Total RFQs</p> </a> <a${addAttribute(`/workspace/rfqs?customer=${customerId}&status=open`, "href")} class="bg-surface-card border border-border rounded-lg p-3 text-center cursor-pointer hover:border-primary/50 hover:bg-surface-elevated transition-colors focus:outline-none focus:ring-2 focus:ring-primary/30 min-h-[44px]"> <p class="text-lg font-bold">${openRfqs}</p><p class="text-xs text-text-muted">Open</p> </a> <a${addAttribute(`/workspace/rfqs?customer=${customerId}&status=won`, "href")} class="bg-surface-card border border-border rounded-lg p-3 text-center cursor-pointer hover:border-primary/50 hover:bg-surface-elevated transition-colors focus:outline-none focus:ring-2 focus:ring-primary/30 min-h-[44px]"> <p class="text-lg font-bold text-success">${wonRfqs}</p><p class="text-xs text-text-muted">Won</p> </a> <a${addAttribute(`/workspace/rfqs?customer=${customerId}&status=lost`, "href")} class="bg-surface-card border border-border rounded-lg p-3 text-center cursor-pointer hover:border-primary/50 hover:bg-surface-elevated transition-colors focus:outline-none focus:ring-2 focus:ring-primary/30 min-h-[44px]"> <p class="text-lg font-bold text-danger">${lostRfqs}</p><p class="text-xs text-text-muted">Lost</p> </a> <button type="button" onclick="document.getElementById('analytics-section')?.scrollIntoView({behavior:'smooth'})" class="bg-surface-card border border-border rounded-lg p-3 text-center cursor-pointer hover:border-primary/50 hover:bg-surface-elevated transition-colors focus:outline-none focus:ring-2 focus:ring-primary/30 min-h-[44px]"> <p class="text-lg font-bold">${winRate}%</p><p class="text-xs text-text-muted">Win Rate</p> </button> <a${addAttribute(`/workspace/rfqs?customer=${customerId}&sort=value`, "href")} class="bg-surface-card border border-border rounded-lg p-3 text-center cursor-pointer hover:border-primary/50 hover:bg-surface-elevated transition-colors focus:outline-none focus:ring-2 focus:ring-primary/30 min-h-[44px]"> <p class="text-sm font-bold"${addAttribute(formatCompactCurrency(totalValue, defaultCurrency).full, "title")}>${formatCompactCurrency(totalValue, defaultCurrency).compact}</p><p class="text-xs text-text-muted">Total Value</p> </a> <a${addAttribute(`/workspace/rfqs?customer=${customerId}&status=won&sort=value`, "href")} class="bg-surface-card border border-border rounded-lg p-3 text-center cursor-pointer hover:border-primary/50 hover:bg-surface-elevated transition-colors focus:outline-none focus:ring-2 focus:ring-primary/30 min-h-[44px]"> <p class="text-sm font-bold text-success"${addAttribute(formatCompactCurrency(wonValue, defaultCurrency).full, "title")}>${formatCompactCurrency(wonValue, defaultCurrency).compact}</p><p class="text-xs text-text-muted">Won Value</p> </a> <button type="button" onclick="document.getElementById('opportunityTracker')?.scrollIntoView({behavior:'smooth'})" class="bg-surface-card border border-border rounded-lg p-3 text-center cursor-pointer hover:border-primary/50 hover:bg-surface-elevated transition-colors focus:outline-none focus:ring-2 focus:ring-primary/30 min-h-[44px]"> <p class="text-sm font-bold">${formatCurrency(pipelineValue, defaultCurrency)}</p><p class="text-xs text-text-muted">Pipeline</p> </button> </div> <!-- SECTION 3: Customer Activity + SECTION 4: Opportunity Tracker --> <div class="grid md:grid-cols-2 gap-6"> <div class="bg-surface-card border border-border rounded-xl p-5"> <h2 class="text-sm font-semibold mb-4">Customer Activity</h2> <div class="grid grid-cols-2 gap-4 text-sm"> <div><span class="text-text-muted">First RFQ</span><p class="font-medium mt-0.5">${formatDate(firstRfqDate)}</p></div> <div><span class="text-text-muted">Last RFQ</span><p class="font-medium mt-0.5">${formatDate(lastRfqDate)}</p></div> <div><span class="text-text-muted">Days Since Last</span><p class="font-medium mt-0.5">${daysSinceLastRfq ?? "\u2014"}</p></div> <div><span class="text-text-muted">Avg/Month</span><p class="font-medium mt-0.5">${avgRfqsPerMonth}</p></div> <div><span class="text-text-muted">Avg Value</span><p class="font-medium mt-0.5">${formatCurrency(avgRfqValue, defaultCurrency)}</p></div> <div><span class="text-text-muted">Active RFQs</span><p class="font-medium mt-0.5">${openRfqs}</p></div> <div><span class="text-text-muted">Overdue</span><p class="font-medium mt-0.5 text-danger">${overdueCount}</p></div> <div><span class="text-text-muted">Due This Week</span><p class="font-medium mt-0.5 text-warning">${dueWeekCount}</p></div> </div> </div> <div class="bg-surface-card border border-border rounded-xl p-5"> <h2 class="text-sm font-semibold mb-4" id="opportunityTracker">Opportunity Tracker</h2> <div class="space-y-4"> <div class="flex items-center justify-between p-3 bg-primary/5 rounded-lg"> <div><p class="text-xs text-text-muted">Active Pipeline</p><p class="text-lg font-bold">${formatCurrency(pipelineValue, defaultCurrency)}</p></div> <span class="text-sm font-medium">${openRfqs} RFQs</span> </div> <div class="flex items-center justify-between p-3 bg-danger/5 rounded-lg"> <div><p class="text-xs text-text-muted">Overdue</p><p class="text-lg font-bold text-danger">${formatCurrency(overdueValue, defaultCurrency)}</p></div> <span class="text-sm font-medium text-danger">${overdueCount} RFQs</span> </div> <div class="flex items-center justify-between p-3 bg-warning/5 rounded-lg"> <div><p class="text-xs text-text-muted">Due This Week</p><p class="text-lg font-bold text-warning">${formatCurrency(dueWeekValue, defaultCurrency)}</p></div> <span class="text-sm font-medium text-warning">${dueWeekCount} RFQs</span> </div> </div> </div> </div> <!-- SECTION 7: Customer Insights --> ${insights.length > 0 && renderTemplate`<div class="bg-surface-card border border-border rounded-xl p-5"> <h2 class="text-sm font-semibold mb-3">Insights</h2> <div class="space-y-2"> ${insights.map((i) => renderTemplate`<div${addAttribute(`flex items-start gap-2 p-2.5 rounded-lg text-sm ${i.type === "warning" ? "bg-warning/5" : "bg-success/5"}`, "class")}> <span>${i.type === "warning" ? "\u26A0\uFE0F" : "\u2705"}</span> <span>${i.text}</span> </div>`)} </div> </div>`} <!-- SECTION 6: Performance Analytics V2 --> ${totalRfqs > 0 ? renderTemplate`<div class="bg-surface-card border border-border rounded-xl p-5" id="analytics-section"> <div class="flex flex-wrap items-center justify-between gap-3 mb-4"> <h2 class="text-sm font-semibold">Performance Analytics</h2> <div class="flex items-center gap-2" id="year-selector-wrap"> <label class="text-xs text-text-muted">Year:</label> <select id="analytics-year" class="px-2.5 py-1.5 bg-surface-elevated border border-border rounded-lg text-xs focus:outline-none focus:border-primary"></select> </div> </div> <!-- View Mode Selector --> <div class="flex flex-wrap items-center gap-3 mb-4 pb-4 border-b border-border"> <div class="flex items-center gap-1 bg-surface-elevated rounded-lg p-0.5 border border-border overflow-x-auto"> <button type="button" data-view="monthly" class="analytics-view-btn px-3 py-1.5 rounded-md text-xs font-medium transition-colors bg-primary text-white whitespace-nowrap">Monthly</button> <button type="button" data-view="quarterly" class="analytics-view-btn px-3 py-1.5 rounded-md text-xs font-medium transition-colors text-text-muted hover:text-text whitespace-nowrap">Quarterly</button> <button type="button" data-view="yearly" class="analytics-view-btn px-3 py-1.5 rounded-md text-xs font-medium transition-colors text-text-muted hover:text-text whitespace-nowrap">Yearly</button> <button type="button" data-view="compare" class="analytics-view-btn px-3 py-1.5 rounded-md text-xs font-medium transition-colors text-text-muted hover:text-text whitespace-nowrap">Compare Years</button> </div> </div> <!-- Compare Years Controls (hidden by default) --> <div id="compare-controls" class="hidden mb-4 pb-4 border-b border-border"> <div class="flex flex-wrap items-center gap-2"> <span class="text-xs text-text-muted">Selected Years:</span> <div id="compare-tags" class="flex flex-wrap gap-1.5"></div> <button type="button" id="add-year-btn" class="inline-flex items-center gap-1 px-2.5 py-1 text-xs text-primary hover:bg-primary/5 rounded-lg border border-dashed border-primary/40 transition-colors"> <svg class="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M12 5v14M5 12h14"></path></svg>
Add Year
</button> <div id="year-dropdown" class="hidden absolute mt-1 bg-surface-card border border-border rounded-lg shadow-lg py-1 z-20"></div> </div> </div> <!-- KPI Summary Row --> <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5" id="kpi-row"> <div class="bg-surface-elevated/50 border border-border/50 rounded-lg p-3 text-center"> <p class="text-lg font-bold" id="kpi-rfqs">0</p><p class="text-[11px] text-text-muted">RFQs Received</p> </div> <div class="bg-surface-elevated/50 border border-border/50 rounded-lg p-3 text-center"> <p class="text-lg font-bold" id="kpi-value">—</p><p class="text-[11px] text-text-muted">RFQ Value</p> </div> <div class="bg-surface-elevated/50 border border-border/50 rounded-lg p-3 text-center"> <p class="text-lg font-bold" id="kpi-winrate">—</p><p class="text-[11px] text-text-muted">Win Rate</p> </div> <div class="bg-surface-elevated/50 border border-border/50 rounded-lg p-3 text-center"> <p class="text-lg font-bold" id="kpi-pipeline">—</p><p class="text-[11px] text-text-muted">Pipeline Value</p> </div> </div> <!-- Metric Selector --> <div class="flex flex-wrap items-center gap-2 mb-6 relative z-10" id="metric-selector-wrap"> <span class="text-xs text-text-muted">Metric:</span> <div class="flex items-center gap-1 overflow-x-auto"> <button type="button" data-metric="count" class="metric-btn px-2.5 py-1 rounded-md text-xs font-medium bg-primary/10 text-primary border border-primary/30">RFQs Received</button> <button type="button" data-metric="value" class="metric-btn px-2.5 py-1 rounded-md text-xs font-medium text-text-muted hover:text-text border border-transparent hover:border-border">RFQ Value</button> <button type="button" data-metric="winRate" class="metric-btn px-2.5 py-1 rounded-md text-xs font-medium text-text-muted hover:text-text border border-transparent hover:border-border">Win Rate</button> <button type="button" data-metric="pipeline" class="metric-btn px-2.5 py-1 rounded-md text-xs font-medium text-text-muted hover:text-text border border-transparent hover:border-border">Pipeline Value</button> </div> </div> <!-- Single Chart Area --> <div id="chart-area" class="h-44 relative overflow-hidden mb-4"></div> <!-- Compare KPI Table (shown in compare mode) --> <div id="compare-kpi-table" class="hidden mb-4"></div> <div id="growth-analysis" class="hidden mb-4"></div> <!-- Insights --> <div id="analytics-insights" class="space-y-2"></div> </div>` : renderTemplate`<div class="bg-surface-card border border-border rounded-xl p-5"> <h2 class="text-sm font-semibold mb-3">Performance Analytics</h2> <p class="text-sm text-text-muted text-center py-6">Not enough historical data available. Performance analytics will automatically appear as more RFQs are received.</p> </div>`} <!-- SECTION 5: RFQ History --> <div class="bg-surface-card border border-border rounded-xl p-5" id="rfq-history-section"> <div class="flex items-center justify-between mb-4"> <h2 class="text-sm font-semibold">RFQ History</h2> <div class="flex items-center gap-3"> <div class="flex items-center gap-1.5"> <span class="text-xs text-text-muted">Show:</span> <select id="rfq-page-size" class="px-2 py-1 bg-surface-elevated border border-border rounded-lg text-xs focus:outline-none focus:border-primary"> <option value="10">10</option> <option value="25">25</option> <option value="50">50</option> <option value="100">100</option> </select> </div> <span class="text-xs text-text-muted">${totalRfqs} total</span> </div> </div> ${allRfqs.length === 0 ? renderTemplate`<p class="text-sm text-text-muted text-center py-8">No RFQs yet. Create one to get started.</p>` : renderTemplate`<div> <div class="overflow-x-auto"> <table class="w-full text-sm"> <thead> <tr class="border-b border-border text-left text-xs text-text-muted"> <th class="pb-2 pr-3">RFQ #</th> <th class="pb-2 pr-3">Date</th> <th class="pb-2 pr-3">Due</th> <th class="pb-2 pr-3">Status</th> <th class="pb-2 pr-3">Priority</th> <th class="pb-2 pr-3 text-right">Value</th> </tr> </thead> <tbody id="rfq-table-body" class="divide-y divide-border"> ${allRfqs.map((r) => renderTemplate`<tr class="hover:bg-surface-elevated/50 rfq-row"> <td class="py-2.5 pr-3"><a${addAttribute(`/workspace/rfqs/${r.id}`, "href")} class="text-primary hover:underline font-medium">${r.rfq_number}</a></td> <td class="py-2.5 pr-3 text-text-muted">${formatDate(r.created_at)}</td> <td class="py-2.5 pr-3 text-text-muted">${formatDate(r.due_date)}</td> <td class="py-2.5 pr-3"><span${addAttribute(`inline-flex px-2 py-0.5 rounded text-xs font-medium ${statusBadge(r.status)}`, "class")}>${(r.status || "").replace("_", " ")}</span></td> <td class="py-2.5 pr-3 text-text-muted capitalize">${r.priority || "\u2014"}</td> <td class="py-2.5 text-right font-medium">${r.estimated_value ? formatCurrency(r.estimated_value, r.currency_code || defaultCurrency) : "\u2014"}</td> </tr>`)} </tbody> </table> </div> <div class="flex flex-col sm:flex-row items-center justify-between gap-3 mt-4 pt-4 border-t border-border"> <span id="rfq-page-info" class="text-xs text-text-muted"></span> <div id="rfq-pagination" class="flex items-center gap-1"></div> </div> </div>`} </div> <!-- SECTION 8: Projects --> ${projects.length > 0 && renderTemplate`<div class="bg-surface-card border border-border rounded-xl p-5"> <h2 class="text-sm font-semibold mb-4">Projects</h2> <div class="divide-y divide-border"> ${projects.map((p) => renderTemplate`<a${addAttribute(`/workspace/projects/${p.id}`, "href")} class="flex items-center justify-between py-3 hover:bg-surface-elevated/50 -mx-2 px-2 rounded-lg transition-colors"> <div> <p class="font-medium text-sm">${p.name}</p> <p class="text-xs text-text-muted mt-0.5">Created ${formatDate(p.created_at)}</p> </div> <div class="flex items-center gap-3"> <span${addAttribute(`inline-flex px-2 py-0.5 rounded text-xs font-medium ${p.status === "active" ? "bg-success/10 text-success" : "bg-gray-500/10 text-gray-400"}`, "class")}>${p.status}</span> <span class="text-xs text-text-muted">${p.rfq_count || 0} RFQs</span> </div> </a>`)} </div> </div>`} <!-- SECTION 9: Activity Timeline --> ${activities.length > 0 && renderTemplate`<div class="bg-surface-card border border-border rounded-xl p-5"> <h2 class="text-sm font-semibold mb-4">Recent Activity</h2> <div class="space-y-3"> ${activities.slice(0, 15).map((a) => renderTemplate`<div class="flex items-start gap-3 text-sm"> <div class="w-2 h-2 mt-1.5 rounded-full bg-primary/50 shrink-0"></div> <div class="flex-1 min-w-0"> <p class="text-text">${a.description}</p> <p class="text-xs text-text-muted mt-0.5">${formatDate(a.created_at)}</p> </div> </div>`)} </div> </div>`} </div> ${totalRfqs > 0 && renderTemplate(_a || (_a = __template(["<script>(function(){", `
    (function() {
      const rfqs = analyticsRfqs;
      const currency = defaultCurrency;
      const sym = { INR: '\u20B9', USD: '$', EUR: '\u20AC', GBP: '\xA3', AED: '\u062F.\u0625', SAR: '\uFDFC', AUD: 'A$', CAD: 'C$', JPY: '\xA5' }[currency] || currency;
      const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
      const COLORS = ['bg-primary', 'bg-success', 'bg-amber-500', 'bg-cyan-500', 'bg-purple-500'];
      const LINE_COLORS = ['#6366f1','#22c55e','#f59e0b','#06b6d4','#a855f7'];

      const years = [...new Set(rfqs.map(r => r.date.slice(0, 4)).filter(Boolean))].sort();
      const currentYear = new Date().getFullYear().toString();
      if (!years.includes(currentYear)) years.push(currentYear);

      // State
      let view = 'monthly';
      let metric = 'count';
      let selectedYear = currentYear;
      let compareYears = [currentYear, String(Number(currentYear) - 1)];

      // Populate year select
      const yearSelect = document.getElementById('analytics-year');
      years.forEach(y => {
        const opt = document.createElement('option');
        opt.value = y; opt.textContent = y;
        if (y === currentYear) opt.selected = true;
        yearSelect.appendChild(opt);
      });

      function fmtVal(v) {
        if (v >= 10000000) return sym + (v / 10000000).toFixed(1) + ' Cr';
        if (v >= 100000) return sym + (v / 100000).toFixed(1) + ' L';
        if (v >= 1000) return sym + (v / 1000).toFixed(1) + 'K';
        return sym + Math.round(v);
      }

      function computeMetrics(rfqList) {
        let count = rfqList.length, value = 0, won = 0, lost = 0, pipeline = 0;
        rfqList.forEach(r => {
          value += r.value;
          if (r.status === 'won') won++;
          else if (r.status === 'lost') lost++;
          else if (r.status !== 'lost') pipeline += r.value;
        });
        const winRate = (won + lost) > 0 ? Math.round((won / (won + lost)) * 100) : null;
        return { count, value, won, lost, pipeline, winRate };
      }

      function aggregate(year) {
        const filtered = rfqs.filter(r => r.date.startsWith(year));
        if (view === 'monthly' || view === 'compare') {
          return MONTHS.map((label, m) => {
            const key = \`\${year}-\${String(m + 1).padStart(2, '0')}\`;
            const bucket = filtered.filter(r => r.date.slice(0, 7) === key);
            return { label, ...computeMetrics(bucket) };
          });
        } else if (view === 'quarterly') {
          return [[0,1,2],[3,4,5],[6,7,8],[9,10,11]].map((ms, qi) => {
            const bucket = filtered.filter(r => ms.includes(parseInt(r.date.slice(5, 7)) - 1));
            return { label: 'Q' + (qi + 1), ...computeMetrics(bucket) };
          });
        } else { // yearly
          return years.map(y => {
            const bucket = rfqs.filter(r => r.date.startsWith(y));
            return { label: y, ...computeMetrics(bucket) };
          });
        }
      }

      function getMetricValue(d) {
        if (metric === 'count') return d.count;
        if (metric === 'value') return d.value;
        if (metric === 'winRate') return d.winRate;
        return d.pipeline;
      }

      function fmtMetric(v) {
        if (metric === 'count') return v;
        if (metric === 'winRate') return v + '%';
        return fmtVal(v);
      }

      function metricLabel() {
        return { count: 'RFQs Received', value: 'RFQ Value', winRate: 'Win Rate', pipeline: 'Pipeline Value' }[metric];
      }

      // KPI update
      function updateKPIs(rfqList) {
        const m = computeMetrics(rfqList);
        document.getElementById('kpi-rfqs').textContent = m.count;
        document.getElementById('kpi-value').textContent = fmtVal(m.value);
        document.getElementById('kpi-winrate').textContent = m.winRate !== null ? m.winRate + '%' : '\u2014';
        document.getElementById('kpi-pipeline').textContent = fmtVal(m.pipeline);
      }

      // Standard chart (bar/line)
      function renderKPIOnly(data, color) {
        const el = document.getElementById('chart-area');
        const populated = data.filter(d => (getMetricValue(d) ?? 0) > 0);
        if (!populated.length) { el.innerHTML = '<div class="flex items-center justify-center h-full text-sm text-text-muted">No data available for selected metric</div>'; return; }
        const d = populated[0];
        const val = getMetricValue(d);
        el.innerHTML = \`<div class="flex items-center justify-center h-full">
          <div class="text-center p-6 bg-surface-elevated/50 border border-border/50 rounded-xl min-w-[200px]">
            <p class="text-3xl font-bold mb-1">\${fmtMetric(val)}</p>
            <p class="text-xs text-text-muted">\${metricLabel()} \xB7 \${d.label}</p>
          </div>
        </div>\`;
      }

      function renderBarChart(data, color) {
        const el = document.getElementById('chart-area');
        const populated = data.filter(d => (getMetricValue(d) ?? 0) > 0);
        if (!populated.length) { el.innerHTML = '<div class="flex items-center justify-center h-full text-sm text-text-muted">No data available for selected metric</div>'; return; }
        const max = Math.max(...populated.map(d => getMetricValue(d)), 1);
        const barAreaH = el.clientHeight - 40;
        el.innerHTML = '<div class="flex items-end gap-3 justify-center px-4" style="height:' + barAreaH + 'px">' + populated.map(d => {
          const val = getMetricValue(d);
          const h = Math.max(8, Math.round((val / max) * barAreaH));
          const tooltip = \`\${d.label}\\n\${metricLabel()}: \${fmtMetric(val)}\\nRFQs: \${d.count}\\nValue: \${fmtVal(d.value)}\\nWin Rate: \${d.winRate !== null ? d.winRate + '%' : '\u2014'}\\nPipeline: \${fmtVal(d.pipeline)}\`;
          return \`<div class="flex flex-col items-center gap-1 group cursor-default" style="flex:1;max-width:120px" title="\${tooltip}">
            <span class="text-[11px] font-medium">\${fmtMetric(val)}</span>
            <div class="w-full \${color} rounded transition-all group-hover:opacity-80" style="height:\${h}px"></div>
            <span class="text-[10px] text-text-muted font-medium">\${d.label}</span>
          </div>\`;
        }).join('') + '</div>';
      }

      function renderStandardChart(data, color) {
        const el = document.getElementById('chart-area');
        const values = data.map(d => getMetricValue(d));
        const numericValues = values.map(v => v ?? 0);
        const max = Math.max(...numericValues, 1);
        const hasData = numericValues.some(v => v > 0) || (metric === 'winRate' && values.some(v => v !== null));
        if (!hasData) {
          el.innerHTML = '<div class="flex items-center justify-center h-full text-sm text-text-muted">No activity recorded for selected year</div>';
          return;
        }
        const populatedCount = numericValues.filter(v => v > 0).length;
        // For yearly view with very few data points, use compact display
        if (populatedCount === 1 && view === 'yearly') { renderKPIOnly(data, color); return; }
        if (populatedCount <= 3 && data.length > 4 && view === 'yearly') { renderBarChart(data, color); return; }

        const barAreaH = el.clientHeight - 40;
        if (view === 'monthly' && populatedCount > 3) {
          // Line chart via SVG
          const w = el.clientWidth || 500;
          const h = el.clientHeight || 176;
          const padX = 30, padY = 20;
          const chartW = w - padX * 2, chartH = h - padY * 2;
          const points = numericValues.map((v, i) => {
            const x = padX + (i / (numericValues.length - 1 || 1)) * chartW;
            const y = padY + chartH - (v / max) * chartH;
            return { x, y, v, label: data[i].label };
          });
          const pathD = points.map((p, i) => \`\${i === 0 ? 'M' : 'L'}\${p.x},\${p.y}\`).join(' ');
          let svg = \`<svg width="100%" height="\${h}" viewBox="0 0 \${w} \${h}" class="overflow-visible">\`;
          for (let i = 0; i <= 4; i++) {
            const y = padY + (i / 4) * chartH;
            svg += \`<line x1="\${padX}" y1="\${y}" x2="\${w - padX}" y2="\${y}" stroke="currentColor" stroke-opacity="0.07"/>\`;
          }
          svg += \`<path d="\${pathD}" fill="none" stroke="\${LINE_COLORS[0]}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>\`;
          points.forEach(p => {
            const tooltip = \`\${p.label}\\n\${metricLabel()}: \${p.v !== null ? fmtMetric(p.v) : 'N/A'}\`;
            svg += \`<circle cx="\${p.x}" cy="\${p.y}" r="3.5" fill="\${LINE_COLORS[0]}"><title>\${tooltip}</title></circle>\`;
          });
          points.forEach(p => {
            svg += \`<text x="\${p.x}" y="\${h - 2}" text-anchor="middle" class="fill-current text-text-muted" style="font-size:9px">\${p.label}</text>\`;
          });
          svg += '</svg>';
          el.innerHTML = svg;
        } else {
          // Bar chart (full data) - use pixel heights, show all periods
          el.innerHTML = '<div class="flex items-end gap-1" style="height:' + barAreaH + 'px">' + data.map((d, i) => {
            const rawVal = values[i];
            const val = numericValues[i];
            const h = val > 0 ? Math.max(4, Math.round((val / max) * barAreaH)) : 0;
            const isNA = metric === 'winRate' && rawVal === null;
            const display = isNA ? 'N/A' : (val > 0 ? fmtMetric(val) : '');
            const tooltip = \`\${d.label}\\n\${metricLabel()}: \${isNA ? 'N/A' : fmtMetric(val)}\\nWon: \${d.won}\\nLost: \${d.lost}\\nRFQs: \${d.count}\`;
            return \`<div class="flex-1 flex flex-col items-center gap-1 group cursor-default" title="\${tooltip}">
              <span class="text-[10px] text-text-muted \${isNA ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'} transition-opacity">\${display}</span>
              <div class="w-full \${val > 0 ? color : 'bg-border/30'} rounded-sm transition-all group-hover:opacity-80" style="height:\${val > 0 ? h : 2}px"></div>
              <span class="text-[9px] text-text-muted">\${d.label}</span>
            </div>\`;
          }).join('') + '</div>';
        }
      }

      // Compare chart (multi-line)
      function renderCompareChart() {
        const el = document.getElementById('chart-area');
        const allData = compareYears.map(y => ({ year: y, data: aggregate(y) }));
        const allValues = allData.flatMap(d => d.data.map(p => getMetricValue(p) ?? 0));
        const max = Math.max(...allValues, 1);
        const hasData = allValues.some(v => v > 0);
        if (!hasData) {
          el.innerHTML = '<div class="flex items-center justify-center h-full text-sm text-text-muted">No data available for selected metric</div>';
          return;
        }
        const w = el.clientWidth || 500;
        const h = el.clientHeight || 176;
        const padX = 30, padY = 20;
        const chartW = w - padX * 2, chartH = h - padY * 2;
        let svg = \`<svg width="100%" height="\${h}" viewBox="0 0 \${w} \${h}" class="overflow-visible">\`;
        // Grid
        for (let i = 0; i <= 4; i++) {
          const y = padY + (i / 4) * chartH;
          svg += \`<line x1="\${padX}" y1="\${y}" x2="\${w - padX}" y2="\${y}" stroke="currentColor" stroke-opacity="0.07"/>\`;
        }
        // Lines per year
        allData.forEach((yd, yi) => {
          const color = LINE_COLORS[yi % LINE_COLORS.length];
          const points = yd.data.map((d, i) => {
            const x = padX + (i / (yd.data.length - 1 || 1)) * chartW;
            const v = getMetricValue(d) ?? 0;
            const y = padY + chartH - (v / max) * chartH;
            return { x, y, v, label: d.label };
          });
          const pathD = points.map((p, i) => \`\${i === 0 ? 'M' : 'L'}\${p.x},\${p.y}\`).join(' ');
          svg += \`<path d="\${pathD}" fill="none" stroke="\${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" opacity="0.85"/>\`;
          points.forEach(p => {
            const tooltip = \`\${yd.year} - \${p.label}\\n\${metricLabel()}: \${p.v !== null ? fmtMetric(p.v) : 'N/A'}\`;
            svg += \`<circle cx="\${p.x}" cy="\${p.y}" r="3" fill="\${color}"><title>\${tooltip}</title></circle>\`;
          });
        });
        // X labels from first dataset
        if (allData.length > 0) {
          const d0 = allData[0].data;
          d0.forEach((d, i) => {
            const x = padX + (i / (d0.length - 1 || 1)) * chartW;
            svg += \`<text x="\${x}" y="\${h - 2}" text-anchor="middle" class="fill-current text-text-muted" style="font-size:9px">\${d.label}</text>\`;
          });
        }
        svg += '</svg>';
        // Legend
        const legend = allData.map((yd, yi) =>
          \`<span class="inline-flex items-center gap-1 text-[11px]"><span class="w-3 h-0.5 rounded" style="background:\${LINE_COLORS[yi % LINE_COLORS.length]}"></span>\${yd.year}</span>\`
        ).join(' ');
        el.innerHTML = svg + \`<div class="flex flex-wrap gap-3 mt-2 justify-center">\${legend}</div>\`;
      }

      // Compare KPI table
      function renderCompareKPITable() {
        const el = document.getElementById('compare-kpi-table');
        if (view !== 'compare') { el.classList.add('hidden'); return; }
        el.classList.remove('hidden');
        const yearMetrics = compareYears.map(y => ({ year: y, ...computeMetrics(rfqs.filter(r => r.date.startsWith(y))) }));
        const rows = [
          { label: 'RFQs', key: 'count', fmt: v => v },
          { label: 'RFQ Value', key: 'value', fmt: fmtVal },
          { label: 'Win Rate', key: 'winRate', fmt: v => v !== null ? v + '%' : '\u2014' },
          { label: 'Pipeline', key: 'pipeline', fmt: fmtVal },
        ];
        let html = '<div class="overflow-x-auto"><table class="w-full text-xs"><thead><tr class="border-b border-border"><th class="pb-2 pr-3 text-left text-text-muted font-medium">Metric</th>';
        yearMetrics.forEach(ym => { html += \`<th class="pb-2 px-2 text-right text-text-muted font-medium">\${ym.year}</th>\`; });
        html += '</tr></thead><tbody class="divide-y divide-border/50">';
        rows.forEach(r => {
          html += \`<tr><td class="py-2 pr-3 font-medium">\${r.label}</td>\`;
          yearMetrics.forEach(ym => { html += \`<td class="py-2 px-2 text-right">\${r.fmt(ym[r.key])}</td>\`; });
          html += '</tr>';
        });
        html += '</tbody></table></div>';
        el.innerHTML = html;
      }

      function renderGrowthAnalysis() {
        const el = document.getElementById('growth-analysis');
        if (view !== 'compare') { el.classList.add('hidden'); return; }
        el.classList.remove('hidden');
        const sorted = [...compareYears].sort();
        const metrics = sorted.map(y => ({ year: y, ...computeMetrics(rfqs.filter(r => r.date.startsWith(y))) }));
        const latest = metrics[metrics.length - 1];
        const prev = metrics[metrics.length - 2];

        function pctChange(curr, old) { return old > 0 ? Math.round(((curr - old) / old) * 100) : (curr > 0 ? 100 : 0); }
        function growthColor(v) { return v > 0 ? 'text-success' : v < 0 ? 'text-danger' : 'text-text-muted'; }
        function growthBg(v) { return v > 0 ? 'bg-success/10' : v < 0 ? 'bg-danger/10' : 'bg-surface-elevated/50'; }
        function growthIcon(v) { return v > 0 ? '\u2191' : v < 0 ? '\u2193' : '\u2014'; }

        const bizGrowth = pctChange(latest.value + latest.pipeline, prev.value + prev.pipeline);
        const revGrowth = pctChange(latest.value, prev.value);
        const rfqGrowth = pctChange(latest.count, prev.count);
        const pipGrowth = pctChange(latest.pipeline, prev.pipeline);
        const winChange = (latest.winRate ?? 0) - (prev.winRate ?? 0);

        const indicators = [
          { label: 'Business Growth', value: bizGrowth, fmt: v => (v > 0 ? '+' : '') + v + '%' },
          { label: 'Revenue Growth', value: revGrowth, fmt: v => (v > 0 ? '+' : '') + v + '%' },
          { label: 'RFQ Growth', value: rfqGrowth, fmt: v => (v > 0 ? '+' : '') + v + '%' },
          { label: 'Pipeline Growth', value: pipGrowth, fmt: v => (v > 0 ? '+' : '') + v + '%' },
          { label: 'Win Rate Change', value: winChange, fmt: v => (v > 0 ? '+' : '') + v + ' pts' },
        ];

        // Health status
        const positives = indicators.filter(i => i.value > 0).length;
        const negatives = indicators.filter(i => i.value < 0).length;
        let health = 'Stable', healthClr = 'text-text-muted', healthBg = 'bg-surface-elevated/50';
        if (positives >= 3) { health = 'Growing'; healthClr = 'text-success'; healthBg = 'bg-success/10'; }
        else if (negatives >= 3) { health = 'Declining'; healthClr = 'text-danger'; healthBg = 'bg-danger/10'; }

        let html = \`<div class="border border-border rounded-lg p-4">
          <div class="flex items-center justify-between mb-3">
            <h3 class="text-xs font-semibold">Customer Growth Analysis</h3>
            <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium \${healthBg} \${healthClr}">\${health}</span>
          </div>
          <div class="grid grid-cols-2 sm:grid-cols-5 gap-2 mb-3">\`;
        indicators.forEach(i => {
          html += \`<div class="p-2 rounded-lg \${growthBg(i.value)} text-center">
            <p class="text-sm font-bold \${growthColor(i.value)}">\${growthIcon(i.value)} \${i.fmt(i.value)}</p>
            <p class="text-[10px] text-text-muted mt-0.5">\${i.label}</p>
          </div>\`;
        });
        html += '</div>';

        // Multi-year analysis (3+ years)
        if (sorted.length >= 3) {
          html += '<div class="border-t border-border/50 pt-3 mt-3"><p class="text-[11px] font-medium text-text-muted mb-2">Multi-Year Trends</p><div class="space-y-1.5 text-xs">';
          // YoY growth
          const yoyRfq = [];
          for (let i = 1; i < metrics.length; i++) {
            yoyRfq.push({ from: metrics[i-1].year, to: metrics[i].year, growth: pctChange(metrics[i].count, metrics[i-1].count) });
          }
          html += '<div class="flex flex-wrap gap-2">';
          yoyRfq.forEach(y => {
            html += \`<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded \${growthBg(y.growth)} \${growthColor(y.growth)} text-[11px]">\${y.from}\u2192\${y.to}: \${y.growth > 0 ? '+' : ''}\${y.growth}%</span>\`;
          });
          html += '</div>';
          // Avg annual growth rate (CAGR-like)
          const first = metrics[0], last = metrics[metrics.length - 1];
          const nYears = sorted.length - 1;
          const avgRevGrowth = first.value > 0 ? Math.round((Math.pow(last.value / first.value, 1 / nYears) - 1) * 100) : (last.value > 0 ? 100 : 0);
          const avgRfqGrowth = first.count > 0 ? Math.round((Math.pow(last.count / first.count, 1 / nYears) - 1) * 100) : (last.count > 0 ? 100 : 0);
          // Long-term trend
          const growthCounts = [];
          for (let i = 1; i < metrics.length; i++) growthCounts.push(metrics[i].count - metrics[i-1].count);
          const allUp = growthCounts.every(g => g > 0);
          const allDown = growthCounts.every(g => g < 0);
          const trend = allUp ? 'Consistently Growing' : allDown ? 'Consistently Declining' : 'Mixed';
          const trendClr = allUp ? 'text-success' : allDown ? 'text-danger' : 'text-text-muted';

          html += \`<div class="grid grid-cols-3 gap-2 mt-2">
            <div class="p-2 bg-surface-elevated/30 rounded text-center"><p class="font-bold \${growthColor(avgRfqGrowth)}">\${avgRfqGrowth > 0 ? '+' : ''}\${avgRfqGrowth}%</p><p class="text-[10px] text-text-muted">Avg RFQ Growth/yr</p></div>
            <div class="p-2 bg-surface-elevated/30 rounded text-center"><p class="font-bold \${growthColor(avgRevGrowth)}">\${avgRevGrowth > 0 ? '+' : ''}\${avgRevGrowth}%</p><p class="text-[10px] text-text-muted">Avg Revenue Growth/yr</p></div>
            <div class="p-2 bg-surface-elevated/30 rounded text-center"><p class="font-bold \${trendClr}">\${trend}</p><p class="text-[10px] text-text-muted">Long-Term Trend</p></div>
          </div>\`;
          html += '</div>';
        }

        html += '</div>';
        el.innerHTML = html;
      }

      // Compare year tags
      function renderCompareTags() {
        const tagsEl = document.getElementById('compare-tags');
        tagsEl.innerHTML = compareYears.map(y =>
          \`<span class="inline-flex items-center gap-1 px-2 py-0.5 bg-primary/10 text-primary rounded text-xs font-medium">\${y}<button type="button" data-remove-year="\${y}" class="hover:text-danger ml-0.5 \${compareYears.length <= 2 ? 'opacity-30 pointer-events-none' : ''}">&times;</button></span>\`
        ).join('');
        tagsEl.querySelectorAll('[data-remove-year]').forEach(btn => {
          btn.addEventListener('click', () => {
            if (compareYears.length <= 2) return;
            compareYears = compareYears.filter(y => y !== btn.dataset.removeYear);
            render();
          });
        });
      }

      // Add year dropdown
      const addYearBtn = document.getElementById('add-year-btn');
      const yearDropdown = document.getElementById('year-dropdown');
      addYearBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (compareYears.length >= 5) return;
        const available = years.filter(y => !compareYears.includes(y));
        if (!available.length) return;
        yearDropdown.innerHTML = available.map(y =>
          \`<button type="button" data-add-year="\${y}" class="block w-full text-left px-3 py-1.5 text-xs hover:bg-surface-elevated transition-colors">\${y}</button>\`
        ).join('');
        yearDropdown.classList.remove('hidden');
        yearDropdown.style.top = addYearBtn.offsetTop + addYearBtn.offsetHeight + 'px';
        yearDropdown.style.left = addYearBtn.offsetLeft + 'px';
        yearDropdown.querySelectorAll('[data-add-year]').forEach(btn => {
          btn.addEventListener('click', () => {
            compareYears.push(btn.dataset.addYear);
            compareYears.sort().reverse();
            yearDropdown.classList.add('hidden');
            render();
          });
        });
      });
      document.addEventListener('click', () => yearDropdown.classList.add('hidden'));

      // Insights
      function generateInsights() {
        const el = document.getElementById('analytics-insights');
        const insights = [];
        if (view === 'compare' && compareYears.length >= 2) {
          const sorted = [...compareYears].sort();
          const latest = sorted[sorted.length - 1];
          const prev = sorted[sorted.length - 2];
          const lm = computeMetrics(rfqs.filter(r => r.date.startsWith(latest)));
          const pm = computeMetrics(rfqs.filter(r => r.date.startsWith(prev)));
          if (pm.count > 0 && lm.count > pm.count) insights.push({ t: 'success', m: \`RFQ volume increased \${Math.round(((lm.count - pm.count) / pm.count) * 100)}% compared to \${prev}.\` });
          else if (pm.count > 0 && lm.count < pm.count) insights.push({ t: 'warning', m: \`RFQ activity lower than \${prev}.\` });
          if (pm.value > 0 && lm.value > pm.value) insights.push({ t: 'success', m: \`RFQ value increased by \${fmtVal(lm.value - pm.value)}.\` });
          if (pm.pipeline > 0 && lm.pipeline > pm.pipeline) insights.push({ t: 'success', m: \`Pipeline value increased \${Math.round(((lm.pipeline - pm.pipeline) / pm.pipeline) * 100)}%.\` });
          if (pm.winRate !== null && lm.winRate !== null && lm.winRate < pm.winRate) insights.push({ t: 'warning', m: \`Win rate decreased by \${pm.winRate - lm.winRate}%.\` });
          else if (pm.winRate !== null && lm.winRate !== null && lm.winRate > pm.winRate) insights.push({ t: 'success', m: \`Win rate improved by \${lm.winRate - pm.winRate}%.\` });
          // Check for consecutive decline
          if (sorted.length >= 3) {
            const y3 = sorted[sorted.length - 3];
            const m3 = computeMetrics(rfqs.filter(r => r.date.startsWith(y3)));
            if (lm.count < pm.count && pm.count < m3.count) insights.push({ t: 'warning', m: 'Customer activity declined for two consecutive years.' });
          }
        } else {
          const data = aggregate(selectedYear);
          if (data.length >= 2) {
            const recent = data[data.length - 1];
            const prev = data[data.length - 2];
            if (prev.count > 0 && recent.count > prev.count * 1.2) insights.push({ t: 'success', m: \`RFQ volume increased \${Math.round(((recent.count - prev.count) / prev.count) * 100)}% vs previous period\` });
            else if (prev.count > 0 && recent.count < prev.count * 0.75) insights.push({ t: 'warning', m: \`RFQ activity decreased \${Math.round(((prev.count - recent.count) / prev.count) * 100)}% vs previous period\` });
            if (prev.winRate !== null && recent.winRate !== null && recent.winRate > prev.winRate + 10) insights.push({ t: 'success', m: \`Win rate improved from \${prev.winRate}% to \${recent.winRate}%\` });
            else if (prev.winRate !== null && recent.winRate !== null && recent.winRate < prev.winRate - 10) insights.push({ t: 'warning', m: \`Win rate declined from \${prev.winRate}% to \${recent.winRate}%\` });
          }
        }
        el.innerHTML = insights.length ? insights.map(i =>
          \`<div class="flex items-start gap-2 p-2.5 rounded-lg text-sm \${i.t === 'warning' ? 'bg-warning/5' : 'bg-success/5'}"><span>\${i.t === 'warning' ? '\u26A0\uFE0F' : '\u2705'}</span><span>\${i.m}</span></div>\`
        ).join('') : '';
      }

      function render() {
        const isCompare = view === 'compare';
        // Toggle UI visibility
        document.getElementById('year-selector-wrap').classList.toggle('hidden', isCompare);
        document.getElementById('compare-controls').classList.toggle('hidden', !isCompare);

        if (isCompare) {
          renderCompareTags();
          const allFiltered = rfqs.filter(r => compareYears.some(y => r.date.startsWith(y)));
          updateKPIs(allFiltered);
          renderCompareChart();
          renderCompareKPITable();
          renderGrowthAnalysis();
        } else {
          const filtered = rfqs.filter(r => view === 'yearly' ? true : r.date.startsWith(selectedYear));
          updateKPIs(view === 'yearly' ? rfqs : filtered);
          const data = aggregate(selectedYear);
          const colorMap = { count: 'bg-primary/60', value: 'bg-success/60', winRate: 'bg-amber-500/60', pipeline: 'bg-cyan-500/60' };
          renderStandardChart(data, colorMap[metric]);
          document.getElementById('compare-kpi-table').classList.add('hidden');
          document.getElementById('growth-analysis').classList.add('hidden');
        }
        generateInsights();
      }

      // View buttons
      document.querySelectorAll('.analytics-view-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          document.querySelectorAll('.analytics-view-btn').forEach(b => { b.classList.remove('bg-primary', 'text-white'); b.classList.add('text-text-muted'); });
          btn.classList.add('bg-primary', 'text-white'); btn.classList.remove('text-text-muted');
          view = btn.dataset.view;
          render();
        });
      });

      // Metric buttons
      document.querySelectorAll('.metric-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          document.querySelectorAll('.metric-btn').forEach(b => { b.classList.remove('bg-primary/10', 'text-primary', 'border-primary/30'); b.classList.add('text-text-muted', 'border-transparent'); });
          btn.classList.add('bg-primary/10', 'text-primary', 'border-primary/30'); btn.classList.remove('text-text-muted', 'border-transparent');
          metric = btn.dataset.metric;
          render();
        });
      });

      // Year select
      yearSelect.addEventListener('change', () => { selectedYear = yearSelect.value; render(); });

      render();
    })();
    })();<\/script>`], ["<script>(function(){", `
    (function() {
      const rfqs = analyticsRfqs;
      const currency = defaultCurrency;
      const sym = { INR: '\u20B9', USD: '$', EUR: '\u20AC', GBP: '\xA3', AED: '\u062F.\u0625', SAR: '\uFDFC', AUD: 'A$', CAD: 'C$', JPY: '\xA5' }[currency] || currency;
      const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
      const COLORS = ['bg-primary', 'bg-success', 'bg-amber-500', 'bg-cyan-500', 'bg-purple-500'];
      const LINE_COLORS = ['#6366f1','#22c55e','#f59e0b','#06b6d4','#a855f7'];

      const years = [...new Set(rfqs.map(r => r.date.slice(0, 4)).filter(Boolean))].sort();
      const currentYear = new Date().getFullYear().toString();
      if (!years.includes(currentYear)) years.push(currentYear);

      // State
      let view = 'monthly';
      let metric = 'count';
      let selectedYear = currentYear;
      let compareYears = [currentYear, String(Number(currentYear) - 1)];

      // Populate year select
      const yearSelect = document.getElementById('analytics-year');
      years.forEach(y => {
        const opt = document.createElement('option');
        opt.value = y; opt.textContent = y;
        if (y === currentYear) opt.selected = true;
        yearSelect.appendChild(opt);
      });

      function fmtVal(v) {
        if (v >= 10000000) return sym + (v / 10000000).toFixed(1) + ' Cr';
        if (v >= 100000) return sym + (v / 100000).toFixed(1) + ' L';
        if (v >= 1000) return sym + (v / 1000).toFixed(1) + 'K';
        return sym + Math.round(v);
      }

      function computeMetrics(rfqList) {
        let count = rfqList.length, value = 0, won = 0, lost = 0, pipeline = 0;
        rfqList.forEach(r => {
          value += r.value;
          if (r.status === 'won') won++;
          else if (r.status === 'lost') lost++;
          else if (r.status !== 'lost') pipeline += r.value;
        });
        const winRate = (won + lost) > 0 ? Math.round((won / (won + lost)) * 100) : null;
        return { count, value, won, lost, pipeline, winRate };
      }

      function aggregate(year) {
        const filtered = rfqs.filter(r => r.date.startsWith(year));
        if (view === 'monthly' || view === 'compare') {
          return MONTHS.map((label, m) => {
            const key = \\\`\\\${year}-\\\${String(m + 1).padStart(2, '0')}\\\`;
            const bucket = filtered.filter(r => r.date.slice(0, 7) === key);
            return { label, ...computeMetrics(bucket) };
          });
        } else if (view === 'quarterly') {
          return [[0,1,2],[3,4,5],[6,7,8],[9,10,11]].map((ms, qi) => {
            const bucket = filtered.filter(r => ms.includes(parseInt(r.date.slice(5, 7)) - 1));
            return { label: 'Q' + (qi + 1), ...computeMetrics(bucket) };
          });
        } else { // yearly
          return years.map(y => {
            const bucket = rfqs.filter(r => r.date.startsWith(y));
            return { label: y, ...computeMetrics(bucket) };
          });
        }
      }

      function getMetricValue(d) {
        if (metric === 'count') return d.count;
        if (metric === 'value') return d.value;
        if (metric === 'winRate') return d.winRate;
        return d.pipeline;
      }

      function fmtMetric(v) {
        if (metric === 'count') return v;
        if (metric === 'winRate') return v + '%';
        return fmtVal(v);
      }

      function metricLabel() {
        return { count: 'RFQs Received', value: 'RFQ Value', winRate: 'Win Rate', pipeline: 'Pipeline Value' }[metric];
      }

      // KPI update
      function updateKPIs(rfqList) {
        const m = computeMetrics(rfqList);
        document.getElementById('kpi-rfqs').textContent = m.count;
        document.getElementById('kpi-value').textContent = fmtVal(m.value);
        document.getElementById('kpi-winrate').textContent = m.winRate !== null ? m.winRate + '%' : '\u2014';
        document.getElementById('kpi-pipeline').textContent = fmtVal(m.pipeline);
      }

      // Standard chart (bar/line)
      function renderKPIOnly(data, color) {
        const el = document.getElementById('chart-area');
        const populated = data.filter(d => (getMetricValue(d) ?? 0) > 0);
        if (!populated.length) { el.innerHTML = '<div class="flex items-center justify-center h-full text-sm text-text-muted">No data available for selected metric</div>'; return; }
        const d = populated[0];
        const val = getMetricValue(d);
        el.innerHTML = \\\`<div class="flex items-center justify-center h-full">
          <div class="text-center p-6 bg-surface-elevated/50 border border-border/50 rounded-xl min-w-[200px]">
            <p class="text-3xl font-bold mb-1">\\\${fmtMetric(val)}</p>
            <p class="text-xs text-text-muted">\\\${metricLabel()} \xB7 \\\${d.label}</p>
          </div>
        </div>\\\`;
      }

      function renderBarChart(data, color) {
        const el = document.getElementById('chart-area');
        const populated = data.filter(d => (getMetricValue(d) ?? 0) > 0);
        if (!populated.length) { el.innerHTML = '<div class="flex items-center justify-center h-full text-sm text-text-muted">No data available for selected metric</div>'; return; }
        const max = Math.max(...populated.map(d => getMetricValue(d)), 1);
        const barAreaH = el.clientHeight - 40;
        el.innerHTML = '<div class="flex items-end gap-3 justify-center px-4" style="height:' + barAreaH + 'px">' + populated.map(d => {
          const val = getMetricValue(d);
          const h = Math.max(8, Math.round((val / max) * barAreaH));
          const tooltip = \\\`\\\${d.label}\\\\n\\\${metricLabel()}: \\\${fmtMetric(val)}\\\\nRFQs: \\\${d.count}\\\\nValue: \\\${fmtVal(d.value)}\\\\nWin Rate: \\\${d.winRate !== null ? d.winRate + '%' : '\u2014'}\\\\nPipeline: \\\${fmtVal(d.pipeline)}\\\`;
          return \\\`<div class="flex flex-col items-center gap-1 group cursor-default" style="flex:1;max-width:120px" title="\\\${tooltip}">
            <span class="text-[11px] font-medium">\\\${fmtMetric(val)}</span>
            <div class="w-full \\\${color} rounded transition-all group-hover:opacity-80" style="height:\\\${h}px"></div>
            <span class="text-[10px] text-text-muted font-medium">\\\${d.label}</span>
          </div>\\\`;
        }).join('') + '</div>';
      }

      function renderStandardChart(data, color) {
        const el = document.getElementById('chart-area');
        const values = data.map(d => getMetricValue(d));
        const numericValues = values.map(v => v ?? 0);
        const max = Math.max(...numericValues, 1);
        const hasData = numericValues.some(v => v > 0) || (metric === 'winRate' && values.some(v => v !== null));
        if (!hasData) {
          el.innerHTML = '<div class="flex items-center justify-center h-full text-sm text-text-muted">No activity recorded for selected year</div>';
          return;
        }
        const populatedCount = numericValues.filter(v => v > 0).length;
        // For yearly view with very few data points, use compact display
        if (populatedCount === 1 && view === 'yearly') { renderKPIOnly(data, color); return; }
        if (populatedCount <= 3 && data.length > 4 && view === 'yearly') { renderBarChart(data, color); return; }

        const barAreaH = el.clientHeight - 40;
        if (view === 'monthly' && populatedCount > 3) {
          // Line chart via SVG
          const w = el.clientWidth || 500;
          const h = el.clientHeight || 176;
          const padX = 30, padY = 20;
          const chartW = w - padX * 2, chartH = h - padY * 2;
          const points = numericValues.map((v, i) => {
            const x = padX + (i / (numericValues.length - 1 || 1)) * chartW;
            const y = padY + chartH - (v / max) * chartH;
            return { x, y, v, label: data[i].label };
          });
          const pathD = points.map((p, i) => \\\`\\\${i === 0 ? 'M' : 'L'}\\\${p.x},\\\${p.y}\\\`).join(' ');
          let svg = \\\`<svg width="100%" height="\\\${h}" viewBox="0 0 \\\${w} \\\${h}" class="overflow-visible">\\\`;
          for (let i = 0; i <= 4; i++) {
            const y = padY + (i / 4) * chartH;
            svg += \\\`<line x1="\\\${padX}" y1="\\\${y}" x2="\\\${w - padX}" y2="\\\${y}" stroke="currentColor" stroke-opacity="0.07"/>\\\`;
          }
          svg += \\\`<path d="\\\${pathD}" fill="none" stroke="\\\${LINE_COLORS[0]}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>\\\`;
          points.forEach(p => {
            const tooltip = \\\`\\\${p.label}\\\\n\\\${metricLabel()}: \\\${p.v !== null ? fmtMetric(p.v) : 'N/A'}\\\`;
            svg += \\\`<circle cx="\\\${p.x}" cy="\\\${p.y}" r="3.5" fill="\\\${LINE_COLORS[0]}"><title>\\\${tooltip}</title></circle>\\\`;
          });
          points.forEach(p => {
            svg += \\\`<text x="\\\${p.x}" y="\\\${h - 2}" text-anchor="middle" class="fill-current text-text-muted" style="font-size:9px">\\\${p.label}</text>\\\`;
          });
          svg += '</svg>';
          el.innerHTML = svg;
        } else {
          // Bar chart (full data) - use pixel heights, show all periods
          el.innerHTML = '<div class="flex items-end gap-1" style="height:' + barAreaH + 'px">' + data.map((d, i) => {
            const rawVal = values[i];
            const val = numericValues[i];
            const h = val > 0 ? Math.max(4, Math.round((val / max) * barAreaH)) : 0;
            const isNA = metric === 'winRate' && rawVal === null;
            const display = isNA ? 'N/A' : (val > 0 ? fmtMetric(val) : '');
            const tooltip = \\\`\\\${d.label}\\\\n\\\${metricLabel()}: \\\${isNA ? 'N/A' : fmtMetric(val)}\\\\nWon: \\\${d.won}\\\\nLost: \\\${d.lost}\\\\nRFQs: \\\${d.count}\\\`;
            return \\\`<div class="flex-1 flex flex-col items-center gap-1 group cursor-default" title="\\\${tooltip}">
              <span class="text-[10px] text-text-muted \\\${isNA ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'} transition-opacity">\\\${display}</span>
              <div class="w-full \\\${val > 0 ? color : 'bg-border/30'} rounded-sm transition-all group-hover:opacity-80" style="height:\\\${val > 0 ? h : 2}px"></div>
              <span class="text-[9px] text-text-muted">\\\${d.label}</span>
            </div>\\\`;
          }).join('') + '</div>';
        }
      }

      // Compare chart (multi-line)
      function renderCompareChart() {
        const el = document.getElementById('chart-area');
        const allData = compareYears.map(y => ({ year: y, data: aggregate(y) }));
        const allValues = allData.flatMap(d => d.data.map(p => getMetricValue(p) ?? 0));
        const max = Math.max(...allValues, 1);
        const hasData = allValues.some(v => v > 0);
        if (!hasData) {
          el.innerHTML = '<div class="flex items-center justify-center h-full text-sm text-text-muted">No data available for selected metric</div>';
          return;
        }
        const w = el.clientWidth || 500;
        const h = el.clientHeight || 176;
        const padX = 30, padY = 20;
        const chartW = w - padX * 2, chartH = h - padY * 2;
        let svg = \\\`<svg width="100%" height="\\\${h}" viewBox="0 0 \\\${w} \\\${h}" class="overflow-visible">\\\`;
        // Grid
        for (let i = 0; i <= 4; i++) {
          const y = padY + (i / 4) * chartH;
          svg += \\\`<line x1="\\\${padX}" y1="\\\${y}" x2="\\\${w - padX}" y2="\\\${y}" stroke="currentColor" stroke-opacity="0.07"/>\\\`;
        }
        // Lines per year
        allData.forEach((yd, yi) => {
          const color = LINE_COLORS[yi % LINE_COLORS.length];
          const points = yd.data.map((d, i) => {
            const x = padX + (i / (yd.data.length - 1 || 1)) * chartW;
            const v = getMetricValue(d) ?? 0;
            const y = padY + chartH - (v / max) * chartH;
            return { x, y, v, label: d.label };
          });
          const pathD = points.map((p, i) => \\\`\\\${i === 0 ? 'M' : 'L'}\\\${p.x},\\\${p.y}\\\`).join(' ');
          svg += \\\`<path d="\\\${pathD}" fill="none" stroke="\\\${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" opacity="0.85"/>\\\`;
          points.forEach(p => {
            const tooltip = \\\`\\\${yd.year} - \\\${p.label}\\\\n\\\${metricLabel()}: \\\${p.v !== null ? fmtMetric(p.v) : 'N/A'}\\\`;
            svg += \\\`<circle cx="\\\${p.x}" cy="\\\${p.y}" r="3" fill="\\\${color}"><title>\\\${tooltip}</title></circle>\\\`;
          });
        });
        // X labels from first dataset
        if (allData.length > 0) {
          const d0 = allData[0].data;
          d0.forEach((d, i) => {
            const x = padX + (i / (d0.length - 1 || 1)) * chartW;
            svg += \\\`<text x="\\\${x}" y="\\\${h - 2}" text-anchor="middle" class="fill-current text-text-muted" style="font-size:9px">\\\${d.label}</text>\\\`;
          });
        }
        svg += '</svg>';
        // Legend
        const legend = allData.map((yd, yi) =>
          \\\`<span class="inline-flex items-center gap-1 text-[11px]"><span class="w-3 h-0.5 rounded" style="background:\\\${LINE_COLORS[yi % LINE_COLORS.length]}"></span>\\\${yd.year}</span>\\\`
        ).join(' ');
        el.innerHTML = svg + \\\`<div class="flex flex-wrap gap-3 mt-2 justify-center">\\\${legend}</div>\\\`;
      }

      // Compare KPI table
      function renderCompareKPITable() {
        const el = document.getElementById('compare-kpi-table');
        if (view !== 'compare') { el.classList.add('hidden'); return; }
        el.classList.remove('hidden');
        const yearMetrics = compareYears.map(y => ({ year: y, ...computeMetrics(rfqs.filter(r => r.date.startsWith(y))) }));
        const rows = [
          { label: 'RFQs', key: 'count', fmt: v => v },
          { label: 'RFQ Value', key: 'value', fmt: fmtVal },
          { label: 'Win Rate', key: 'winRate', fmt: v => v !== null ? v + '%' : '\u2014' },
          { label: 'Pipeline', key: 'pipeline', fmt: fmtVal },
        ];
        let html = '<div class="overflow-x-auto"><table class="w-full text-xs"><thead><tr class="border-b border-border"><th class="pb-2 pr-3 text-left text-text-muted font-medium">Metric</th>';
        yearMetrics.forEach(ym => { html += \\\`<th class="pb-2 px-2 text-right text-text-muted font-medium">\\\${ym.year}</th>\\\`; });
        html += '</tr></thead><tbody class="divide-y divide-border/50">';
        rows.forEach(r => {
          html += \\\`<tr><td class="py-2 pr-3 font-medium">\\\${r.label}</td>\\\`;
          yearMetrics.forEach(ym => { html += \\\`<td class="py-2 px-2 text-right">\\\${r.fmt(ym[r.key])}</td>\\\`; });
          html += '</tr>';
        });
        html += '</tbody></table></div>';
        el.innerHTML = html;
      }

      function renderGrowthAnalysis() {
        const el = document.getElementById('growth-analysis');
        if (view !== 'compare') { el.classList.add('hidden'); return; }
        el.classList.remove('hidden');
        const sorted = [...compareYears].sort();
        const metrics = sorted.map(y => ({ year: y, ...computeMetrics(rfqs.filter(r => r.date.startsWith(y))) }));
        const latest = metrics[metrics.length - 1];
        const prev = metrics[metrics.length - 2];

        function pctChange(curr, old) { return old > 0 ? Math.round(((curr - old) / old) * 100) : (curr > 0 ? 100 : 0); }
        function growthColor(v) { return v > 0 ? 'text-success' : v < 0 ? 'text-danger' : 'text-text-muted'; }
        function growthBg(v) { return v > 0 ? 'bg-success/10' : v < 0 ? 'bg-danger/10' : 'bg-surface-elevated/50'; }
        function growthIcon(v) { return v > 0 ? '\u2191' : v < 0 ? '\u2193' : '\u2014'; }

        const bizGrowth = pctChange(latest.value + latest.pipeline, prev.value + prev.pipeline);
        const revGrowth = pctChange(latest.value, prev.value);
        const rfqGrowth = pctChange(latest.count, prev.count);
        const pipGrowth = pctChange(latest.pipeline, prev.pipeline);
        const winChange = (latest.winRate ?? 0) - (prev.winRate ?? 0);

        const indicators = [
          { label: 'Business Growth', value: bizGrowth, fmt: v => (v > 0 ? '+' : '') + v + '%' },
          { label: 'Revenue Growth', value: revGrowth, fmt: v => (v > 0 ? '+' : '') + v + '%' },
          { label: 'RFQ Growth', value: rfqGrowth, fmt: v => (v > 0 ? '+' : '') + v + '%' },
          { label: 'Pipeline Growth', value: pipGrowth, fmt: v => (v > 0 ? '+' : '') + v + '%' },
          { label: 'Win Rate Change', value: winChange, fmt: v => (v > 0 ? '+' : '') + v + ' pts' },
        ];

        // Health status
        const positives = indicators.filter(i => i.value > 0).length;
        const negatives = indicators.filter(i => i.value < 0).length;
        let health = 'Stable', healthClr = 'text-text-muted', healthBg = 'bg-surface-elevated/50';
        if (positives >= 3) { health = 'Growing'; healthClr = 'text-success'; healthBg = 'bg-success/10'; }
        else if (negatives >= 3) { health = 'Declining'; healthClr = 'text-danger'; healthBg = 'bg-danger/10'; }

        let html = \\\`<div class="border border-border rounded-lg p-4">
          <div class="flex items-center justify-between mb-3">
            <h3 class="text-xs font-semibold">Customer Growth Analysis</h3>
            <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium \\\${healthBg} \\\${healthClr}">\\\${health}</span>
          </div>
          <div class="grid grid-cols-2 sm:grid-cols-5 gap-2 mb-3">\\\`;
        indicators.forEach(i => {
          html += \\\`<div class="p-2 rounded-lg \\\${growthBg(i.value)} text-center">
            <p class="text-sm font-bold \\\${growthColor(i.value)}">\\\${growthIcon(i.value)} \\\${i.fmt(i.value)}</p>
            <p class="text-[10px] text-text-muted mt-0.5">\\\${i.label}</p>
          </div>\\\`;
        });
        html += '</div>';

        // Multi-year analysis (3+ years)
        if (sorted.length >= 3) {
          html += '<div class="border-t border-border/50 pt-3 mt-3"><p class="text-[11px] font-medium text-text-muted mb-2">Multi-Year Trends</p><div class="space-y-1.5 text-xs">';
          // YoY growth
          const yoyRfq = [];
          for (let i = 1; i < metrics.length; i++) {
            yoyRfq.push({ from: metrics[i-1].year, to: metrics[i].year, growth: pctChange(metrics[i].count, metrics[i-1].count) });
          }
          html += '<div class="flex flex-wrap gap-2">';
          yoyRfq.forEach(y => {
            html += \\\`<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded \\\${growthBg(y.growth)} \\\${growthColor(y.growth)} text-[11px]">\\\${y.from}\u2192\\\${y.to}: \\\${y.growth > 0 ? '+' : ''}\\\${y.growth}%</span>\\\`;
          });
          html += '</div>';
          // Avg annual growth rate (CAGR-like)
          const first = metrics[0], last = metrics[metrics.length - 1];
          const nYears = sorted.length - 1;
          const avgRevGrowth = first.value > 0 ? Math.round((Math.pow(last.value / first.value, 1 / nYears) - 1) * 100) : (last.value > 0 ? 100 : 0);
          const avgRfqGrowth = first.count > 0 ? Math.round((Math.pow(last.count / first.count, 1 / nYears) - 1) * 100) : (last.count > 0 ? 100 : 0);
          // Long-term trend
          const growthCounts = [];
          for (let i = 1; i < metrics.length; i++) growthCounts.push(metrics[i].count - metrics[i-1].count);
          const allUp = growthCounts.every(g => g > 0);
          const allDown = growthCounts.every(g => g < 0);
          const trend = allUp ? 'Consistently Growing' : allDown ? 'Consistently Declining' : 'Mixed';
          const trendClr = allUp ? 'text-success' : allDown ? 'text-danger' : 'text-text-muted';

          html += \\\`<div class="grid grid-cols-3 gap-2 mt-2">
            <div class="p-2 bg-surface-elevated/30 rounded text-center"><p class="font-bold \\\${growthColor(avgRfqGrowth)}">\\\${avgRfqGrowth > 0 ? '+' : ''}\\\${avgRfqGrowth}%</p><p class="text-[10px] text-text-muted">Avg RFQ Growth/yr</p></div>
            <div class="p-2 bg-surface-elevated/30 rounded text-center"><p class="font-bold \\\${growthColor(avgRevGrowth)}">\\\${avgRevGrowth > 0 ? '+' : ''}\\\${avgRevGrowth}%</p><p class="text-[10px] text-text-muted">Avg Revenue Growth/yr</p></div>
            <div class="p-2 bg-surface-elevated/30 rounded text-center"><p class="font-bold \\\${trendClr}">\\\${trend}</p><p class="text-[10px] text-text-muted">Long-Term Trend</p></div>
          </div>\\\`;
          html += '</div>';
        }

        html += '</div>';
        el.innerHTML = html;
      }

      // Compare year tags
      function renderCompareTags() {
        const tagsEl = document.getElementById('compare-tags');
        tagsEl.innerHTML = compareYears.map(y =>
          \\\`<span class="inline-flex items-center gap-1 px-2 py-0.5 bg-primary/10 text-primary rounded text-xs font-medium">\\\${y}<button type="button" data-remove-year="\\\${y}" class="hover:text-danger ml-0.5 \\\${compareYears.length <= 2 ? 'opacity-30 pointer-events-none' : ''}">&times;</button></span>\\\`
        ).join('');
        tagsEl.querySelectorAll('[data-remove-year]').forEach(btn => {
          btn.addEventListener('click', () => {
            if (compareYears.length <= 2) return;
            compareYears = compareYears.filter(y => y !== btn.dataset.removeYear);
            render();
          });
        });
      }

      // Add year dropdown
      const addYearBtn = document.getElementById('add-year-btn');
      const yearDropdown = document.getElementById('year-dropdown');
      addYearBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (compareYears.length >= 5) return;
        const available = years.filter(y => !compareYears.includes(y));
        if (!available.length) return;
        yearDropdown.innerHTML = available.map(y =>
          \\\`<button type="button" data-add-year="\\\${y}" class="block w-full text-left px-3 py-1.5 text-xs hover:bg-surface-elevated transition-colors">\\\${y}</button>\\\`
        ).join('');
        yearDropdown.classList.remove('hidden');
        yearDropdown.style.top = addYearBtn.offsetTop + addYearBtn.offsetHeight + 'px';
        yearDropdown.style.left = addYearBtn.offsetLeft + 'px';
        yearDropdown.querySelectorAll('[data-add-year]').forEach(btn => {
          btn.addEventListener('click', () => {
            compareYears.push(btn.dataset.addYear);
            compareYears.sort().reverse();
            yearDropdown.classList.add('hidden');
            render();
          });
        });
      });
      document.addEventListener('click', () => yearDropdown.classList.add('hidden'));

      // Insights
      function generateInsights() {
        const el = document.getElementById('analytics-insights');
        const insights = [];
        if (view === 'compare' && compareYears.length >= 2) {
          const sorted = [...compareYears].sort();
          const latest = sorted[sorted.length - 1];
          const prev = sorted[sorted.length - 2];
          const lm = computeMetrics(rfqs.filter(r => r.date.startsWith(latest)));
          const pm = computeMetrics(rfqs.filter(r => r.date.startsWith(prev)));
          if (pm.count > 0 && lm.count > pm.count) insights.push({ t: 'success', m: \\\`RFQ volume increased \\\${Math.round(((lm.count - pm.count) / pm.count) * 100)}% compared to \\\${prev}.\\\` });
          else if (pm.count > 0 && lm.count < pm.count) insights.push({ t: 'warning', m: \\\`RFQ activity lower than \\\${prev}.\\\` });
          if (pm.value > 0 && lm.value > pm.value) insights.push({ t: 'success', m: \\\`RFQ value increased by \\\${fmtVal(lm.value - pm.value)}.\\\` });
          if (pm.pipeline > 0 && lm.pipeline > pm.pipeline) insights.push({ t: 'success', m: \\\`Pipeline value increased \\\${Math.round(((lm.pipeline - pm.pipeline) / pm.pipeline) * 100)}%.\\\` });
          if (pm.winRate !== null && lm.winRate !== null && lm.winRate < pm.winRate) insights.push({ t: 'warning', m: \\\`Win rate decreased by \\\${pm.winRate - lm.winRate}%.\\\` });
          else if (pm.winRate !== null && lm.winRate !== null && lm.winRate > pm.winRate) insights.push({ t: 'success', m: \\\`Win rate improved by \\\${lm.winRate - pm.winRate}%.\\\` });
          // Check for consecutive decline
          if (sorted.length >= 3) {
            const y3 = sorted[sorted.length - 3];
            const m3 = computeMetrics(rfqs.filter(r => r.date.startsWith(y3)));
            if (lm.count < pm.count && pm.count < m3.count) insights.push({ t: 'warning', m: 'Customer activity declined for two consecutive years.' });
          }
        } else {
          const data = aggregate(selectedYear);
          if (data.length >= 2) {
            const recent = data[data.length - 1];
            const prev = data[data.length - 2];
            if (prev.count > 0 && recent.count > prev.count * 1.2) insights.push({ t: 'success', m: \\\`RFQ volume increased \\\${Math.round(((recent.count - prev.count) / prev.count) * 100)}% vs previous period\\\` });
            else if (prev.count > 0 && recent.count < prev.count * 0.75) insights.push({ t: 'warning', m: \\\`RFQ activity decreased \\\${Math.round(((prev.count - recent.count) / prev.count) * 100)}% vs previous period\\\` });
            if (prev.winRate !== null && recent.winRate !== null && recent.winRate > prev.winRate + 10) insights.push({ t: 'success', m: \\\`Win rate improved from \\\${prev.winRate}% to \\\${recent.winRate}%\\\` });
            else if (prev.winRate !== null && recent.winRate !== null && recent.winRate < prev.winRate - 10) insights.push({ t: 'warning', m: \\\`Win rate declined from \\\${prev.winRate}% to \\\${recent.winRate}%\\\` });
          }
        }
        el.innerHTML = insights.length ? insights.map(i =>
          \\\`<div class="flex items-start gap-2 p-2.5 rounded-lg text-sm \\\${i.t === 'warning' ? 'bg-warning/5' : 'bg-success/5'}"><span>\\\${i.t === 'warning' ? '\u26A0\uFE0F' : '\u2705'}</span><span>\\\${i.m}</span></div>\\\`
        ).join('') : '';
      }

      function render() {
        const isCompare = view === 'compare';
        // Toggle UI visibility
        document.getElementById('year-selector-wrap').classList.toggle('hidden', isCompare);
        document.getElementById('compare-controls').classList.toggle('hidden', !isCompare);

        if (isCompare) {
          renderCompareTags();
          const allFiltered = rfqs.filter(r => compareYears.some(y => r.date.startsWith(y)));
          updateKPIs(allFiltered);
          renderCompareChart();
          renderCompareKPITable();
          renderGrowthAnalysis();
        } else {
          const filtered = rfqs.filter(r => view === 'yearly' ? true : r.date.startsWith(selectedYear));
          updateKPIs(view === 'yearly' ? rfqs : filtered);
          const data = aggregate(selectedYear);
          const colorMap = { count: 'bg-primary/60', value: 'bg-success/60', winRate: 'bg-amber-500/60', pipeline: 'bg-cyan-500/60' };
          renderStandardChart(data, colorMap[metric]);
          document.getElementById('compare-kpi-table').classList.add('hidden');
          document.getElementById('growth-analysis').classList.add('hidden');
        }
        generateInsights();
      }

      // View buttons
      document.querySelectorAll('.analytics-view-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          document.querySelectorAll('.analytics-view-btn').forEach(b => { b.classList.remove('bg-primary', 'text-white'); b.classList.add('text-text-muted'); });
          btn.classList.add('bg-primary', 'text-white'); btn.classList.remove('text-text-muted');
          view = btn.dataset.view;
          render();
        });
      });

      // Metric buttons
      document.querySelectorAll('.metric-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          document.querySelectorAll('.metric-btn').forEach(b => { b.classList.remove('bg-primary/10', 'text-primary', 'border-primary/30'); b.classList.add('text-text-muted', 'border-transparent'); });
          btn.classList.add('bg-primary/10', 'text-primary', 'border-primary/30'); btn.classList.remove('text-text-muted', 'border-transparent');
          metric = btn.dataset.metric;
          render();
        });
      });

      // Year select
      yearSelect.addEventListener('change', () => { selectedYear = yearSelect.value; render(); });

      render();
    })();
    })();<\/script>`])), defineScriptVars({ analyticsRfqs, defaultCurrency }))}${allRfqs.length > 0 && renderTemplate(_b || (_b = __template(["<script>\n    (function() {\n      const rows = Array.from(document.querySelectorAll('#rfq-table-body .rfq-row'));\n      const total = rows.length;\n      if (!total) return;\n      const sizeSelect = document.getElementById('rfq-page-size');\n      const info = document.getElementById('rfq-page-info');\n      const nav = document.getElementById('rfq-pagination');\n\n      const params = new URLSearchParams(window.location.search);\n      let pageSize = parseInt(params.get('pageSize')) || 10;\n      let page = parseInt(params.get('page')) || 1;\n      sizeSelect.value = String([10,25,50,100].includes(pageSize) ? pageSize : 10);\n\n      function render() {\n        const totalPages = Math.ceil(total / pageSize);\n        page = Math.max(1, Math.min(page, totalPages));\n        const start = (page - 1) * pageSize;\n        const end = Math.min(start + pageSize, total);\n\n        rows.forEach((r, i) => r.style.display = (i >= start && i < end) ? '' : 'none');\n        info.textContent = `Showing ${start + 1}\u2013${end} of ${total} RFQs`;\n\n        // Pagination buttons\n        let btns = '';\n        const btnCls = 'px-2.5 py-1 rounded text-xs font-medium transition-colors';\n        const act = `${btnCls} bg-primary text-white`;\n        const def = `${btnCls} hover:bg-surface-elevated text-text-muted`;\n        const dis = `${btnCls} text-text-muted/40 pointer-events-none`;\n\n        btns += `<button class=\"${page === 1 ? dis : def}\" data-p=\"${page - 1}\">&laquo; Prev</button>`;\n        // Show max 5 page buttons\n        let s = Math.max(1, page - 2), e = Math.min(totalPages, s + 4);\n        s = Math.max(1, e - 4);\n        for (let i = s; i <= e; i++) {\n          btns += `<button class=\"${i === page ? act : def}\" data-p=\"${i}\">${i}</button>`;\n        }\n        btns += `<button class=\"${page === totalPages ? dis : def}\" data-p=\"${page + 1}\">Next &raquo;</button>`;\n        nav.innerHTML = btns;\n\n        // Update URL without reload\n        const url = new URL(window.location);\n        url.searchParams.set('page', page);\n        url.searchParams.set('pageSize', pageSize);\n        history.replaceState(null, '', url);\n      }\n\n      nav.addEventListener('click', (e) => {\n        const btn = e.target.closest('[data-p]');\n        if (btn) { page = parseInt(btn.dataset.p); render(); }\n      });\n      sizeSelect.addEventListener('change', () => { pageSize = parseInt(sizeSelect.value); page = 1; render(); });\n      render();\n    })();\n    <\/script>"], ["<script>\n    (function() {\n      const rows = Array.from(document.querySelectorAll('#rfq-table-body .rfq-row'));\n      const total = rows.length;\n      if (!total) return;\n      const sizeSelect = document.getElementById('rfq-page-size');\n      const info = document.getElementById('rfq-page-info');\n      const nav = document.getElementById('rfq-pagination');\n\n      const params = new URLSearchParams(window.location.search);\n      let pageSize = parseInt(params.get('pageSize')) || 10;\n      let page = parseInt(params.get('page')) || 1;\n      sizeSelect.value = String([10,25,50,100].includes(pageSize) ? pageSize : 10);\n\n      function render() {\n        const totalPages = Math.ceil(total / pageSize);\n        page = Math.max(1, Math.min(page, totalPages));\n        const start = (page - 1) * pageSize;\n        const end = Math.min(start + pageSize, total);\n\n        rows.forEach((r, i) => r.style.display = (i >= start && i < end) ? '' : 'none');\n        info.textContent = \\`Showing \\${start + 1}\u2013\\${end} of \\${total} RFQs\\`;\n\n        // Pagination buttons\n        let btns = '';\n        const btnCls = 'px-2.5 py-1 rounded text-xs font-medium transition-colors';\n        const act = \\`\\${btnCls} bg-primary text-white\\`;\n        const def = \\`\\${btnCls} hover:bg-surface-elevated text-text-muted\\`;\n        const dis = \\`\\${btnCls} text-text-muted/40 pointer-events-none\\`;\n\n        btns += \\`<button class=\"\\${page === 1 ? dis : def}\" data-p=\"\\${page - 1}\">&laquo; Prev</button>\\`;\n        // Show max 5 page buttons\n        let s = Math.max(1, page - 2), e = Math.min(totalPages, s + 4);\n        s = Math.max(1, e - 4);\n        for (let i = s; i <= e; i++) {\n          btns += \\`<button class=\"\\${i === page ? act : def}\" data-p=\"\\${i}\">\\${i}</button>\\`;\n        }\n        btns += \\`<button class=\"\\${page === totalPages ? dis : def}\" data-p=\"\\${page + 1}\">Next &raquo;</button>\\`;\n        nav.innerHTML = btns;\n\n        // Update URL without reload\n        const url = new URL(window.location);\n        url.searchParams.set('page', page);\n        url.searchParams.set('pageSize', pageSize);\n        history.replaceState(null, '', url);\n      }\n\n      nav.addEventListener('click', (e) => {\n        const btn = e.target.closest('[data-p]');\n        if (btn) { page = parseInt(btn.dataset.p); render(); }\n      });\n      sizeSelect.addEventListener('change', () => { pageSize = parseInt(sizeSelect.value); page = 1; render(); });\n      render();\n    })();\n    <\/script>"])))}` })}`;
}, "C:/Sheet Metal Calculator/src/pages/workspace/customers/[id]/index.astro", void 0);

const $$file = "C:/Sheet Metal Calculator/src/pages/workspace/customers/[id]/index.astro";
const $$url = "/workspace/customers/[id]/";

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  default: $$Index,
  file: $$file,
  prerender,
  url: $$url
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
