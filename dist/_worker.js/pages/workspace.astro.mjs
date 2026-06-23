globalThis.process ??= {}; globalThis.process.env ??= {};
import { c as createAstro, a as createComponent, m as maybeRenderHead, r as renderTemplate, f as renderComponent, b as addAttribute, g as renderScript } from '../chunks/astro/server_mi8S-P_H.mjs';
import { $ as $$WorkspaceLayout } from '../chunks/WorkspaceLayout_Bf7zAoo6.mjs';
import { S as SQL, R as REMINDER_SQL, t as todayIST } from '../chunks/rfq-filters_CDccfxI4.mjs';
import { a as formatCompactCurrency } from '../chunks/currency_vK3dncls.mjs';
import { g as getWorkflowRole } from '../chunks/rbac_kD9lRziG.mjs';
import { a as getUserTier } from '../chunks/workspaces_Deo4MOX5.mjs';
export { renderers } from '../renderers.mjs';

const $$Astro$1 = createAstro("https://mfgcal.com");
const $$RoleDashboard = createComponent(async ($$result, $$props, $$slots) => {
  const Astro2 = $$result.createAstro($$Astro$1, $$props, $$slots);
  Astro2.self = $$RoleDashboard;
  const { role, data, pipelineDisplay } = Astro2.props;
  return renderTemplate`${role === "business_development" && renderTemplate`${maybeRenderHead()}<div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-3"><a href="/workspace/rfqs" class="bg-surface-card border border-border rounded-lg p-3"><p class="text-text-muted text-xs">Created This Month</p><p class="text-xl font-semibold mt-1">${data.created}</p></a><a href="/workspace/rfqs?status=reviewing" class="bg-surface-card border border-border rounded-lg p-3"><p class="text-text-muted text-xs">Awaiting PD</p><p class="text-xl font-semibold mt-1">${data.awaitingPD}</p></a><a href="/workspace/rfqs?status=quote_ready" class="bg-surface-card border border-border rounded-lg p-3"><p class="text-text-muted text-xs">Awaiting Quote</p><p class="text-xl font-semibold mt-1">${data.awaitingQuote}</p></a><a href="/workspace/rfqs?status=won" class="bg-surface-card border border-success rounded-lg p-3"><p class="text-text-muted text-xs">Won</p><p class="text-xl font-semibold mt-1 text-success">${data.won}</p></a><a href="/workspace/rfqs?status=lost" class="bg-surface-card border border-danger rounded-lg p-3"><p class="text-text-muted text-xs">Lost</p><p class="text-xl font-semibold mt-1 text-danger">${data.lost}</p></a><div class="bg-surface-card border border-border rounded-lg p-3"><p class="text-text-muted text-xs">Win Rate</p><p class="text-xl font-semibold mt-1">${data.winRate}%</p></div><div class="bg-surface-card border border-border rounded-lg p-3"><p class="text-text-muted text-xs">Pipeline</p><p class="text-xl font-semibold mt-1">${pipelineDisplay}</p></div></div>`}${role === "product_development" && renderTemplate`<div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3"><a href="/workspace/rfqs?status=reviewing" class="bg-surface-card border border-border rounded-lg p-3"><p class="text-text-muted text-xs">RFQs Assigned</p><p class="text-xl font-semibold mt-1">${data.assigned}</p></a><a href="/workspace/rfqs?status=reviewing" class="bg-surface-card border border-border rounded-lg p-3"><p class="text-text-muted text-xs">In Preparation</p><p class="text-xl font-semibold mt-1">${data.preparation}</p></a><a href="/workspace/rfqs?status=consolidation" class="bg-surface-card border border-border rounded-lg p-3"><p class="text-text-muted text-xs">Consolidation</p><p class="text-xl font-semibold mt-1">${data.consolidation}</p></a><div class="bg-surface-card border border-warning rounded-lg p-3"><p class="text-text-muted text-xs">Clarifications</p><p class="text-xl font-semibold mt-1 text-warning">${data.clarifications}</p></div><div class="bg-surface-card border border-danger rounded-lg p-3"><p class="text-text-muted text-xs">Rejections</p><p class="text-xl font-semibold mt-1 text-danger">${data.rejections}</p></div><div class="bg-surface-card border border-danger rounded-lg p-3"><p class="text-text-muted text-xs">Overdue</p><p class="text-xl font-semibold mt-1 text-danger">${data.overdue}</p></div></div>`}${role === "dept_reviewer" && renderTemplate`<div class="grid grid-cols-2 sm:grid-cols-4 gap-3"><a href="/workspace/tasks?status=assigned" class="bg-surface-card border border-border rounded-lg p-3"><p class="text-text-muted text-xs">Assigned</p><p class="text-xl font-semibold mt-1">${data.assigned}</p></a><a href="/workspace/tasks?status=in_progress" class="bg-surface-card border border-primary rounded-lg p-3"><p class="text-text-muted text-xs">In Progress</p><p class="text-xl font-semibold mt-1 text-primary">${data.inProgress}</p></a><a href="/workspace/tasks?status=completed" class="bg-surface-card border border-success rounded-lg p-3"><p class="text-text-muted text-xs">Completed</p><p class="text-xl font-semibold mt-1 text-success">${data.completed}</p></a><div class="bg-surface-card border border-danger rounded-lg p-3"><p class="text-text-muted text-xs">Overdue</p><p class="text-xl font-semibold mt-1 text-danger">${data.overdue}</p></div></div>`}${role === "customer_pricing" && renderTemplate`<div class="grid grid-cols-2 sm:grid-cols-3 gap-3"><a href="/workspace/rfqs?status=costing" class="bg-surface-card border border-warning rounded-lg p-3"><p class="text-text-muted text-xs">Awaiting Costing</p><p class="text-xl font-semibold mt-1 text-warning">${data.awaitingCost}</p></a><a href="/workspace/rfqs?status=quote_ready" class="bg-surface-card border border-primary rounded-lg p-3"><p class="text-text-muted text-xs">Quotes Ready</p><p class="text-xl font-semibold mt-1 text-primary">${data.awaitingQuote}</p></a><a href="/workspace/rfqs?status=quote_sent" class="bg-surface-card border border-success rounded-lg p-3"><p class="text-text-muted text-xs">Submitted</p><p class="text-xl font-semibold mt-1 text-success">${data.submitted}</p></a></div>`}`;
}, "C:/Sheet Metal Calculator/src/components/RoleDashboard.astro", void 0);

const $$Astro = createAstro("https://mfgcal.com");
const prerender = false;
const $$Index = createComponent(async ($$result, $$props, $$slots) => {
  const Astro2 = $$result.createAstro($$Astro, $$props, $$slots);
  Astro2.self = $$Index;
  const user = Astro2.locals.user;
  const db = Astro2.locals.runtime.env.DB;
  const wfRole = getWorkflowRole(user);
  const userTier = getUserTier(user.role);
  const isDeptUser = userTier === "department";
  let roleData = {};
  if (wfRole === "business_development") {
    const [created, awaitingPD, awaitingQuote, won, lost, pipeline] = await Promise.all([
      db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE company_id = ? AND created_at >= date('now','start of month')`).bind(user.company_id).first(),
      db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE company_id = ? AND status = 'reviewing'`).bind(user.company_id).first(),
      db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE company_id = ? AND status = 'quote_ready'`).bind(user.company_id).first(),
      db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE company_id = ? AND status = 'won'`).bind(user.company_id).first(),
      db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE company_id = ? AND status = 'lost'`).bind(user.company_id).first(),
      db.prepare(`SELECT COALESCE(SUM(estimated_value),0) as v FROM rfqs WHERE company_id = ? AND status NOT IN ('won','lost','archived')`).bind(user.company_id).first()
    ]);
    const wonN = won?.c || 0;
    const lostN = lost?.c || 0;
    roleData = { created: created?.c || 0, awaitingPD: awaitingPD?.c || 0, awaitingQuote: awaitingQuote?.c || 0, won: wonN, lost: lostN, winRate: wonN + lostN > 0 ? Math.round(wonN / (wonN + lostN) * 100) : 0, pipeline: pipeline?.v || 0 };
  } else if (wfRole === "product_development") {
    const [assigned, preparation, consolidation, clarifications, rejections, overdue] = await Promise.all([
      db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE company_id = ? AND status IN ('reviewing','parallel_review','consolidation')`).bind(user.company_id).first(),
      db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE company_id = ? AND status = 'reviewing'`).bind(user.company_id).first(),
      db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE company_id = ? AND status = 'consolidation'`).bind(user.company_id).first(),
      db.prepare(`SELECT COUNT(*) as c FROM rfq_parallel_reviews WHERE company_id = ? AND status = 'clarification_requested'`).bind(user.company_id).first().catch(() => ({ c: 0 })),
      db.prepare(`SELECT COUNT(*) as c FROM rfq_parallel_reviews WHERE company_id = ? AND status = 'rejected'`).bind(user.company_id).first().catch(() => ({ c: 0 })),
      db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE company_id = ? AND status IN ('reviewing','parallel_review','consolidation') AND due_date < date('now')`).bind(user.company_id).first()
    ]);
    roleData = { assigned: assigned?.c || 0, preparation: preparation?.c || 0, consolidation: consolidation?.c || 0, clarifications: clarifications?.c || 0, rejections: rejections?.c || 0, overdue: overdue?.c || 0 };
  } else if (["manufacturing_engineering", "tool_engineering", "material", "sourcing"].includes(wfRole)) {
    const [myAssigned, myProgress, myCompleted, myOverdue2] = await Promise.all([
      db.prepare(`SELECT COUNT(*) as c FROM rfq_parallel_reviews WHERE assigned_to = ? AND status = 'pending'`).bind(user.id).first().catch(() => ({ c: 0 })),
      db.prepare(`SELECT COUNT(*) as c FROM rfq_parallel_reviews WHERE assigned_to = ? AND status = 'in_progress'`).bind(user.id).first().catch(() => ({ c: 0 })),
      db.prepare(`SELECT COUNT(*) as c FROM rfq_parallel_reviews WHERE assigned_to = ? AND status = 'completed'`).bind(user.id).first().catch(() => ({ c: 0 })),
      db.prepare(`SELECT COUNT(*) as c FROM rfq_parallel_reviews WHERE assigned_to = ? AND status = 'pending' AND created_at < date('now','-7 days')`).bind(user.id).first().catch(() => ({ c: 0 }))
    ]);
    roleData = { assigned: myAssigned?.c || 0, inProgress: myProgress?.c || 0, completed: myCompleted?.c || 0, overdue: myOverdue2?.c || 0 };
  } else if (wfRole === "customer_pricing") {
    const [awaitingCost, awaitingQuote, submitted] = await Promise.all([
      db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE company_id = ? AND status = 'costing'`).bind(user.company_id).first(),
      db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE company_id = ? AND status = 'quote_ready'`).bind(user.company_id).first(),
      db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE company_id = ? AND status = 'quote_sent'`).bind(user.company_id).first()
    ]);
    roleData = { awaitingCost: awaitingCost?.c || 0, awaitingQuote: awaitingQuote?.c || 0, submitted: submitted?.c || 0 };
  }
  let totalRfqs = null, activeRfqs = null, dueThisWeek = null, overdueRfqs = null, wonRfqs = null, lostRfqs = null;
  if (!isDeptUser) {
    [totalRfqs, activeRfqs, dueThisWeek, overdueRfqs, wonRfqs, lostRfqs] = await Promise.all([
      db.prepare("SELECT COUNT(*) as c FROM rfqs WHERE company_id = ?").bind(user.company_id).first(),
      db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE company_id = ? AND ${SQL.active}`).bind(user.company_id).first(),
      db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE company_id = ? AND ${SQL.dueThisWeek}`).bind(user.company_id).first(),
      db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE company_id = ? AND ${SQL.overdue}`).bind(user.company_id).first(),
      db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE company_id = ? AND ${SQL.won}`).bind(user.company_id).first(),
      db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE company_id = ? AND ${SQL.lost}`).bind(user.company_id).first()
    ]);
  }
  const isManagerRole = !isDeptUser && ["management", "admin", "read_only"].includes(wfRole);
  let recentActivity, myPending, myOverdue, myAwaitingAction;
  let pipelineValue = { results: [] }, wonValue = { results: [] }, lostValue = { results: [] };
  let overdueList = { results: [] }, dueTodayList = { results: [] };
  if (isDeptUser) {
    [recentActivity, myPending, myOverdue, myAwaitingAction] = await Promise.all([
      db.prepare("SELECT type, entity_type, description, created_at FROM activity WHERE user_id = ? ORDER BY created_at DESC LIMIT 8").bind(user.id).all(),
      db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE company_id = ? AND assigned_to = ? AND ${SQL.active}`).bind(user.company_id, user.id).first().catch(() => ({ c: 0 })),
      db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE company_id = ? AND assigned_to = ? AND ${SQL.overdue}`).bind(user.company_id, user.id).first().catch(() => ({ c: 0 })),
      db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE company_id = ? AND assigned_to = ? AND ${SQL.active} AND due_date <= date('now','+5 hours','+30 minutes')`).bind(user.company_id, user.id).first().catch(() => ({ c: 0 }))
    ]);
  } else {
    const myWorkFilter = isManagerRole ? `company_id = ?` : `company_id = ? AND assigned_to = ?`;
    const myWorkBinds = isManagerRole ? [user.company_id] : [user.company_id, user.id];
    [recentActivity, myPending, myOverdue, myAwaitingAction, pipelineValue, wonValue, lostValue, overdueList, dueTodayList] = await Promise.all([
      db.prepare("SELECT type, entity_type, description, created_at FROM activity WHERE user_id = ? ORDER BY created_at DESC LIMIT 8").bind(user.id).all(),
      db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE ${myWorkFilter} AND ${SQL.active}`).bind(...myWorkBinds).first().catch(() => ({ c: 0 })),
      db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE ${myWorkFilter} AND ${SQL.overdue}`).bind(...myWorkBinds).first().catch(() => ({ c: 0 })),
      db.prepare(`SELECT COUNT(*) as c FROM rfqs WHERE ${myWorkFilter} AND ${SQL.active} AND due_date <= date('now','+5 hours','+30 minutes')`).bind(...myWorkBinds).first().catch(() => ({ c: 0 })),
      db.prepare(`SELECT currency_code, SUM(estimated_value) as total FROM rfqs WHERE company_id = ? AND estimated_value IS NOT NULL AND ${SQL.active} GROUP BY currency_code ORDER BY total DESC`).bind(user.company_id).all(),
      db.prepare(`SELECT currency_code, SUM(estimated_value) as total FROM rfqs WHERE company_id = ? AND estimated_value IS NOT NULL AND ${SQL.won} GROUP BY currency_code ORDER BY total DESC`).bind(user.company_id).all(),
      db.prepare(`SELECT currency_code, SUM(estimated_value) as total FROM rfqs WHERE company_id = ? AND estimated_value IS NOT NULL AND ${SQL.lost} GROUP BY currency_code ORDER BY total DESC`).bind(user.company_id).all(),
      db.prepare(`SELECT r.id, r.rfq_number, r.part_name, r.due_date, r.status, c.company_name as customer_name FROM rfqs r LEFT JOIN customers c ON r.customer_id = c.id WHERE r.company_id = ? AND ${REMINDER_SQL.overdue} ORDER BY r.due_date ASC`).bind(user.company_id).all(),
      db.prepare(`SELECT r.id, r.rfq_number, r.part_name, r.due_date, r.status, c.company_name as customer_name FROM rfqs r LEFT JOIN customers c ON r.customer_id = c.id WHERE r.company_id = ? AND ${REMINDER_SQL.dueToday} ORDER BY r.rfq_number`).bind(user.company_id).all()
    ]);
  }
  const myWorkQueue = { pending: myPending?.c || 0, overdue: myOverdue?.c || 0, awaitingAction: myAwaitingAction?.c || 0 };
  todayIST();
  const kpis = !isDeptUser ? [
    { label: "Total RFQs", value: totalRfqs?.c || 0, color: "primary", icon: "clipboard", href: "/workspace/rfqs", tooltip: "All RFQs regardless of status" },
    { label: "Active RFQs", value: activeRfqs?.c || 0, color: "primary", icon: "clipboard", href: "/workspace/rfqs?status=open", tooltip: "RFQs not yet won or lost" },
    { label: "Due This Week", value: dueThisWeek?.c || 0, color: "warning", icon: "clock", href: "/workspace/rfqs?due_date=due_this_week", tooltip: "Active RFQs due within the next 7 days" },
    { label: "Overdue RFQs", value: overdueRfqs?.c || 0, color: "danger", icon: "alert", href: "/workspace/rfqs?due_date=overdue&status=open", tooltip: "Active RFQs past their due date" },
    { label: "Won RFQs", value: wonRfqs?.c || 0, color: "success", icon: "check", href: "/workspace/rfqs?status=won", tooltip: "RFQs marked as won" },
    { label: "Lost RFQs", value: lostRfqs?.c || 0, color: "danger", icon: "x", href: "/workspace/rfqs?status=lost", tooltip: "RFQs marked as lost" }
  ] : [];
  roleData.assigned ?? 0;
  roleData.preparation ?? 0;
  roleData.consolidation ?? 0;
  roleData.clarifications ?? 0;
  roleData.rejections ?? 0;
  roleData.overdue ?? 0;
  roleData.created ?? 0;
  roleData.awaitingPD ?? 0;
  roleData.awaitingQuote ?? 0;
  roleData.won ?? 0;
  roleData.lost ?? 0;
  roleData.winRate ?? 0;
  const rdPipeline = roleData.pipeline ?? 0;
  roleData.inProgress ?? 0;
  roleData.completed ?? 0;
  roleData.awaitingCost ?? 0;
  roleData.submitted ?? 0;
  const pipelineDisplay = rdPipeline >= 1e7 ? "\u20B9" + (rdPipeline / 1e7).toFixed(1) + "Cr" : rdPipeline >= 1e5 ? "\u20B9" + (rdPipeline / 1e5).toFixed(1) + "L" : "\u20B9" + rdPipeline.toLocaleString("en-IN");
  function timeAgo(date) {
    const diff = Date.now() - new Date(date).getTime();
    const mins = Math.floor(diff / 6e4);
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h ago`;
    const days = Math.floor(hrs / 24);
    return `${days}d ago`;
  }
  const stageNames = { new: "New", reviewing: "Product Development Review", parallel_review: "Parallel Department Review", consolidation: "Consolidation", costing: "Customer Pricing", quote_preparation: "Quote Preparation", management_review: "Management Review", quote_ready: "Quote Ready", quote_sent: "Quote Sent", won: "Won", lost: "Lost", archived: "Archived" };
  function humanizeActivity(desc) {
    const match = desc.match(/Status changed:\s*(\w+)\s*→\s*(\w+)/i);
    if (match) {
      const from = stageNames[match[1]] || match[1].replace(/_/g, " ");
      const to = stageNames[match[2]] || match[2].replace(/_/g, " ");
      return `Moved from ${from} to ${to}`;
    }
    return desc.replace(/\b([a-z]+_[a-z_]+)\b/g, (m) => stageNames[m] || m.replace(/_/g, " "));
  }
  return renderTemplate`${renderComponent($$result, "WorkspaceLayout", $$WorkspaceLayout, { "title": "Dashboard", "user": user }, { "default": async ($$result2) => renderTemplate` ${maybeRenderHead()}<div class="space-y-6"> <!-- Greeting --> <div> <h1 class="heading-1-workspace">Welcome back, ${user.name.split(" ")[0]}</h1> <p class="text-text-muted text-sm mt-1"> ${wfRole === "business_development" && "Customer & RFQ Acquisition"} ${wfRole === "product_development" && "Technical RFQ Management"} ${wfRole === "manufacturing_engineering" && "Manufacturing Feasibility"} ${wfRole === "tool_engineering" && "Tooling Feasibility"} ${wfRole === "material" && "Raw Material Feasibility"} ${wfRole === "sourcing" && "Supplier & Bought-Out Part Reviews"} ${wfRole === "customer_pricing" && "Costing & Quotation"} ${wfRole === "management" && "Executive Overview"} ${wfRole === "admin" && "System Administration"} ${wfRole === "read_only" && "RFQ Status View"} </p> </div> <!-- ROLE-BASED KPIs --> ${wfRole === "business_development" && renderTemplate`${renderComponent($$result2, "RoleDashboard", $$RoleDashboard, { "role": "business_development", "data": roleData, "pipelineDisplay": pipelineDisplay })}`} ${wfRole === "product_development" && renderTemplate`${renderComponent($$result2, "RoleDashboard", $$RoleDashboard, { "role": "product_development", "data": roleData, "pipelineDisplay": "" })}`} ${["manufacturing_engineering", "tool_engineering", "material", "sourcing"].includes(wfRole) && renderTemplate`${renderComponent($$result2, "RoleDashboard", $$RoleDashboard, { "role": "dept_reviewer", "data": roleData, "pipelineDisplay": "" })}`} ${wfRole === "customer_pricing" && renderTemplate`${renderComponent($$result2, "RoleDashboard", $$RoleDashboard, { "role": "customer_pricing", "data": roleData, "pipelineDisplay": "" })}`} ${(wfRole === "management" || wfRole === "admin") && renderTemplate`<p class="text-xs text-text-muted">Full executive view</p>
      <a href="/workspace/queue" class="inline-flex items-center gap-2 mt-2 px-4 py-2 bg-primary text-white text-xs font-medium rounded-lg hover:bg-primary-hover transition-colors">📊 Department Queue & Bottleneck Dashboard →</a>`} <!-- Generic KPI Cards (hidden for department users) --> ${!isDeptUser && renderTemplate`<div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3"> ${kpis.map((kpi) => renderTemplate`<a${addAttribute(kpi.href, "href")}${addAttribute(kpi.tooltip, "title")} class="bg-surface-card border border-border rounded-xl p-4 hover:border-primary hover:-translate-y-1 hover:shadow-lg cursor-pointer transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 focus:ring-offset-surface block"> <div class="flex items-center gap-2 mb-2"> <div${addAttribute(["w-8 h-8 rounded-lg flex items-center justify-center", `bg-${kpi.color}/10`], "class:list")}> ${kpi.icon === "clipboard" && renderTemplate`<svg class="w-4 h-4 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"></path></svg>`} ${kpi.icon === "clock" && renderTemplate`<svg class="w-4 h-4 text-warning" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"></circle><path d="M12 6v6l4 2"></path></svg>`} ${kpi.icon === "alert" && renderTemplate`<svg class="w-4 h-4 text-danger" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0zM12 9v4M12 17h.01"></path></svg>`} ${kpi.icon === "check" && renderTemplate`<svg class="w-4 h-4 text-success" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M22 11.08V12a10 10 0 11-5.93-9.14"></path><path d="M22 4L12 14.01l-3-3"></path></svg>`} ${kpi.icon === "x" && renderTemplate`<svg class="w-4 h-4 text-danger" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"></circle><path d="M15 9l-6 6M9 9l6 6"></path></svg>`} </div> </div> <p class="text-2xl font-bold">${kpi.value}</p> <p class="text-xs text-text-muted mt-0.5">${kpi.label}</p> </a>`)} </div>

    <!-- Two-column layout for activity and upcoming -->
    <div class="grid lg:grid-cols-3 gap-6"> <!-- Pipeline / Won / Lost Value --> ${(pipelineValue.results.length > 0 || wonValue.results.length > 0 || lostValue.results.length > 0) && renderTemplate`<div class="lg:col-span-3 grid grid-cols-1 sm:grid-cols-3 gap-4"> <div class="bg-surface-card border border-border rounded-xl p-5 flex flex-col"> <div class="flex items-center gap-2 mb-3"> <span class="w-2 h-2 rounded-full bg-blue-500"></span> <h3 class="heading-3-label">Active Pipeline</h3> </div> <div class="space-y-2 flex-1"> ${pipelineValue.results.length > 0 ? pipelineValue.results.map((row) => renderTemplate`<div class="flex items-center justify-between"> <span class="text-xs text-text-muted">${row.currency_code}</span> <span class="text-sm font-semibold text-blue-500"${addAttribute(formatCompactCurrency(Number(row.total), row.currency_code).full, "title")}>${formatCompactCurrency(Number(row.total), row.currency_code).compact}</span> </div>`) : renderTemplate`<p class="text-xs text-text-muted">No data</p>`} </div> </div> <div class="bg-surface-card border border-border rounded-xl p-5 flex flex-col"> <div class="flex items-center gap-2 mb-3"> <span class="w-2 h-2 rounded-full bg-success"></span> <h3 class="heading-3-label">Won Value</h3> </div> <div class="space-y-2 flex-1"> ${wonValue.results.length > 0 ? wonValue.results.map((row) => renderTemplate`<div class="flex items-center justify-between"> <span class="text-xs text-text-muted">${row.currency_code}</span> <span class="text-sm font-semibold text-success"${addAttribute(formatCompactCurrency(Number(row.total), row.currency_code).full, "title")}>${formatCompactCurrency(Number(row.total), row.currency_code).compact}</span> </div>`) : renderTemplate`<p class="text-xs text-text-muted">No data</p>`} </div> </div> <div class="bg-surface-card border border-border rounded-xl p-5 flex flex-col"> <div class="flex items-center gap-2 mb-3"> <span class="w-2 h-2 rounded-full bg-danger"></span> <h3 class="heading-3-label">Lost Value</h3> </div> <div class="space-y-2 flex-1"> ${lostValue.results.length > 0 ? lostValue.results.map((row) => renderTemplate`<div class="flex items-center justify-between"> <span class="text-xs text-text-muted">${row.currency_code}</span> <span class="text-sm font-semibold text-danger"${addAttribute(formatCompactCurrency(Number(row.total), row.currency_code).full, "title")}>${formatCompactCurrency(Number(row.total), row.currency_code).compact}</span> </div>`) : renderTemplate`<p class="text-xs text-text-muted">No data</p>`} </div> </div> </div>`} <!-- Recent Activity + Reminder Center — 2-col layout --> <div${addAttribute(["lg:col-span-3 grid grid-cols-1 gap-4", !isDeptUser && "lg:grid-cols-2"], "class:list")}> <!-- Recent Activity --> <div class="bg-surface-card border border-border rounded-xl flex flex-col min-h-[360px] max-h-[420px]"> <div class="p-4 border-b border-border shrink-0"> <h2 class="heading-2-workspace">Recent Activity</h2> </div> <div class="p-4 overflow-y-auto flex-1"> ${recentActivity.results.length === 0 ? renderTemplate`<p class="text-sm text-text-muted text-center py-6">No activity yet.</p>` : renderTemplate`<div class="space-y-3"> ${recentActivity.results.map((item) => renderTemplate`<div class="flex items-start gap-3"> <div class="w-2 h-2 rounded-full bg-primary mt-2 shrink-0"></div> <div class="flex-1"> <p class="text-sm">${humanizeActivity(item.description)}</p> <p class="text-xs text-text-muted">${timeAgo(item.created_at)}</p> </div> </div>`)} </div>`} </div> </div> <!-- Reminder Center (hidden for department users) --> ${!isDeptUser && renderTemplate`<div class="bg-surface-card border border-border rounded-xl flex flex-col min-h-[360px] max-h-[420px]"> <div class="p-4 border-b border-border shrink-0"> <h2 class="heading-2-workspace flex items-center gap-2"> <svg class="w-4 h-4 text-warning" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M18 8A6 6 0 006 8c0 7-3 9-3 9h18s-3-2-3-9M13.73 21a2 2 0 01-3.46 0"></path></svg>
Reminder Center
</h2> </div> <div class="p-4 overflow-y-auto flex-1"> ${overdueList.results.length === 0 && dueTodayList.results.length === 0 ? renderTemplate`<p class="text-sm text-text-muted text-center py-6">No urgent items — all caught up!</p>` : renderTemplate`<div class="grid grid-cols-2 gap-3"> <div> <h4 class="text-xs font-medium text-danger mb-2 uppercase tracking-wide">🚨 Overdue (${overdueList.results.length})</h4> <div class="space-y-1.5" data-paginated-col><div data-paginated-list> ${overdueList.results.map((r) => {
    const daysOverdue = Math.floor((Date.now() - new Date(r.due_date).getTime()) / 864e5);
    return renderTemplate`<a${addAttribute(`/workspace/rfqs/${r.id}`, "href")} data-paginated-item class="block p-2 bg-danger/5 border border-danger/20 rounded-lg hover:bg-danger/10 transition-colors"> <p class="text-xs font-medium truncate">${r.rfq_number}</p> ${r.customer_name && renderTemplate`<p class="text-[10px] text-text-muted truncate">${r.customer_name}</p>`} <div class="flex items-center justify-between mt-0.5"> <span class="text-[10px] text-danger">${daysOverdue}d overdue</span> <span class="text-[10px] px-1 rounded bg-surface-elevated text-text-muted capitalize">${r.status?.replace(/_/g, " ")}</span> </div> </a>`;
  })} </div></div> </div> <div> <h4 class="text-xs font-medium text-warning mb-2 uppercase tracking-wide">⚠ Due Today (${dueTodayList.results.length})</h4> <div class="space-y-1.5" data-paginated-col><div data-paginated-list> ${dueTodayList.results.map((r) => renderTemplate`<a${addAttribute(`/workspace/rfqs/${r.id}`, "href")} data-paginated-item class="block p-2 bg-warning/5 border border-warning/20 rounded-lg hover:bg-warning/10 transition-colors"> <p class="text-xs font-medium truncate">${r.rfq_number}</p> ${r.customer_name && renderTemplate`<p class="text-[10px] text-text-muted truncate">${r.customer_name}</p>`} <span class="text-[10px] px-1 rounded bg-surface-elevated text-text-muted capitalize">${r.status?.replace(/_/g, " ")}</span> </a>`)} </div></div> </div> </div>`} </div> </div>`} </div> </div>

    <!-- My Work Queue -->
    <div class="bg-surface-card border border-border rounded-xl"> <div class="p-4 border-b border-border"> <h2 class="heading-2-workspace flex items-center gap-2"> <svg class="w-4 h-4 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4"></path></svg> ${isManagerRole ? "Company Work Queue" : "My Work Queue"} </h2> </div> <div class="p-4 grid grid-cols-1 sm:grid-cols-3 gap-4"> <a${addAttribute(isManagerRole ? "/workspace/rfqs?status=open" : isDeptUser ? "/workspace/queue" : "/workspace/rfqs?assigned_to=me&status=open", "href")} class="flex items-center gap-3 p-4 bg-primary/5 border border-primary/20 rounded-lg hover:bg-primary/10 transition-colors"> <div class="text-2xl font-bold text-primary">${myWorkQueue.pending}</div> <div><p class="text-sm font-medium">${isManagerRole ? "Active RFQs" : "My Pending RFQs"}</p><p class="text-xs text-text-muted">${isManagerRole ? "Company-wide active" : "Assigned to me, active"}</p></div> </a> <a${addAttribute(isManagerRole ? "/workspace/rfqs?due_date=overdue&status=open" : isDeptUser ? "/workspace/queue" : "/workspace/rfqs?assigned_to=me&due_date=overdue", "href")} class="flex items-center gap-3 p-4 bg-danger/5 border border-danger/20 rounded-lg hover:bg-danger/10 transition-colors"> <div class="text-2xl font-bold text-danger">${myWorkQueue.overdue}</div> <div><p class="text-sm font-medium">${isManagerRole ? "Overdue RFQs" : "My Overdue RFQs"}</p><p class="text-xs text-text-muted">Past due date</p></div> </a> <a${addAttribute(isManagerRole ? "/workspace/rfqs?due_date=due_this_week&status=open" : isDeptUser ? "/workspace/queue" : "/workspace/rfqs?assigned_to=me&due_date=due_this_week", "href")} class="flex items-center gap-3 p-4 bg-warning/5 border border-warning/20 rounded-lg hover:bg-warning/10 transition-colors"> <div class="text-2xl font-bold text-warning">${myWorkQueue.awaitingAction}</div> <div><p class="text-sm font-medium">Awaiting Action</p><p class="text-xs text-text-muted">Due today or overdue</p></div> </a> </div> </div>

    <!-- Quick Actions -->
    ${!isDeptUser && renderTemplate`<div class="grid sm:grid-cols-3 gap-3"> <a href="/workspace/rfqs/new" class="flex items-center gap-3 p-4 bg-surface-card border border-border rounded-xl hover:border-primary transition-colors"> <div class="w-10 h-10 bg-primary/10 rounded-lg flex items-center justify-center"> <svg class="w-5 h-5 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M12 5v14M5 12h14"></path></svg> </div> <div> <p class="text-sm font-medium">New RFQ</p> <p class="text-xs text-text-muted">Track a new quote request</p> </div> </a> <a href="/workspace/projects/new" class="flex items-center gap-3 p-4 bg-surface-card border border-border rounded-xl hover:border-primary transition-colors"> <div class="w-10 h-10 bg-primary/10 rounded-lg flex items-center justify-center"> <svg class="w-5 h-5 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z"></path></svg> </div> <div> <p class="text-sm font-medium">New Project</p> <p class="text-xs text-text-muted">Organize your work</p> </div> </a> <a href="/" class="flex items-center gap-3 p-4 bg-surface-card border border-border rounded-xl hover:border-primary transition-colors"> <div class="w-10 h-10 bg-primary/10 rounded-lg flex items-center justify-center"> <svg class="w-5 h-5 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M4 7V4h16v3M9 20h6M12 4v16"></path></svg> </div> <div> <p class="text-sm font-medium">Calculators</p> <p class="text-xs text-text-muted">Run a calculation</p> </div> </a> </div>`}
    ${isDeptUser && renderTemplate`<div class="grid sm:grid-cols-2 gap-3"> <a href="/workspace/queue" class="flex items-center gap-3 p-4 bg-surface-card border border-border rounded-xl hover:border-primary transition-colors"> <div class="w-10 h-10 bg-primary/10 rounded-lg flex items-center justify-center"> <svg class="w-5 h-5 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"></path></svg> </div> <div> <p class="text-sm font-medium">My Queue</p> <p class="text-xs text-text-muted">View assigned work</p> </div> </a> <a href="/workspace/search" class="flex items-center gap-3 p-4 bg-surface-card border border-border rounded-xl hover:border-primary transition-colors"> <div class="w-10 h-10 bg-primary/10 rounded-lg flex items-center justify-center"> <svg class="w-5 h-5 text-primary" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"></circle><path d="M21 21l-4.35-4.35"></path></svg> </div> <div> <p class="text-sm font-medium">Search</p> <p class="text-xs text-text-muted">Find assigned RFQs</p> </div> </a> </div>`}
  

  ${renderScript($$result2, "C:/Sheet Metal Calculator/src/pages/workspace/index.astro?astro&type=script&index=0&lang.ts")}`}</div>` })}`;
}, "C:/Sheet Metal Calculator/src/pages/workspace/index.astro", void 0);

const $$file = "C:/Sheet Metal Calculator/src/pages/workspace/index.astro";
const $$url = "/workspace/";

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  default: $$Index,
  file: $$file,
  prerender,
  url: $$url
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
