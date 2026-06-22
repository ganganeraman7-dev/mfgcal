globalThis.process ??= {}; globalThis.process.env ??= {};
import { c as createAstro, a as createComponent, m as maybeRenderHead, d as renderComponent, F as Fragment, r as renderTemplate, b as addAttribute, e as renderScript } from '../../chunks/astro/server_BaikB3hC.mjs';
import { $ as $$WorkspaceLayout } from '../../chunks/WorkspaceLayout_BOv69cEc.mjs';
import { f as formatCurrency } from '../../chunks/currency_Bu2grnLS.mjs';
import { t as todayIST, D as DATE_NOW_IST, S as SQL } from '../../chunks/rfq-filters_f7-Ug8KD.mjs';
import { canTransition } from '../../chunks/rfq-pipeline_3QP5oX7Z.mjs';
import { l as logAudit, g as getClientIp } from '../../chunks/audit_Da4RSEQ0.mjs';
export { renderers } from '../../renderers.mjs';

const $$Astro$1 = createAstro("https://mfgcal.com");
const $$RfqKpiCards = createComponent(async ($$result, $$props, $$slots) => {
  const Astro2 = $$result.createAstro($$Astro$1, $$props, $$slots);
  Astro2.self = $$RfqKpiCards;
  const { kpiMode, metrics, defaultCurrency, yearFilter } = Astro2.props;
  const c = (v) => formatCurrency(v, defaultCurrency);
  return renderTemplate`${maybeRenderHead()}<div class="grid grid-cols-2 lg:grid-cols-5 gap-3"> ${kpiMode === "status_open" && renderTemplate`${renderComponent($$result, "Fragment", Fragment, {}, { "default": async ($$result2) => renderTemplate` <a href="/workspace/rfqs?status=open" class="bg-surface-card border border-border rounded-lg p-3 sm:p-4 hover:border-primary/50 transition-colors"> <p class="text-text-muted text-xs">Active RFQs</p> <p class="text-xl font-semibold mt-1">${metrics.totalRfqs}</p> </a> <div class="bg-surface-card border border-border rounded-lg p-3 sm:p-4"> <p class="text-text-muted text-xs">Pipeline Value</p> <p class="text-xl font-semibold mt-1">${c(metrics.pipelineValue)}</p> </div> <div class="bg-surface-card border border-border rounded-lg p-3 sm:p-4"> <p class="text-text-muted text-xs">Due This Week</p> <p class="text-xl font-semibold mt-1">${metrics.dueThisWeekCount}</p> </div> <div class="bg-surface-card border border-border rounded-lg p-3 sm:p-4"> <p class="text-text-muted text-xs">Open Overdue RFQs</p> <p${addAttribute(["text-xl font-semibold mt-1", metrics.overdueCount > 0 ? "text-danger" : ""], "class:list")}>${metrics.overdueCount}</p> </div> <div class="bg-surface-card border border-success/30 rounded-lg p-3 sm:p-4"> <p class="text-text-muted text-xs">Won This Year</p> <p class="text-xl font-semibold mt-1 text-success">${c(metrics.wonThisYearValue)}</p> </div> ` })}`} ${kpiMode === "status_reviewing" && renderTemplate`${renderComponent($$result, "Fragment", Fragment, {}, { "default": async ($$result2) => renderTemplate` <div class="bg-surface-card border border-purple-500/30 rounded-lg p-3 sm:p-4"> <p class="text-text-muted text-xs">RFQs In Review</p> <p class="text-xl font-semibold mt-1 text-purple-400">${metrics.totalRfqs}</p> </div> <div class="bg-surface-card border border-border rounded-lg p-3 sm:p-4"> <p class="text-text-muted text-xs">Review Backlog</p> <p class="text-xl font-semibold mt-1">${metrics.totalRfqs}</p> </div> <div class="bg-surface-card border border-border rounded-lg p-3 sm:p-4"> <p class="text-text-muted text-xs">Average Review Age</p> <p class="text-xl font-semibold mt-1">${metrics.avgAge} Days</p> </div> <div class="bg-surface-card border border-border rounded-lg p-3 sm:p-4"> <p class="text-text-muted text-xs">Overdue Reviews</p> <p${addAttribute(["text-xl font-semibold mt-1", metrics.overdueCount > 0 ? "text-danger" : ""], "class:list")}>${metrics.overdueCount}</p> </div> <div class="bg-surface-card border border-danger/30 rounded-lg p-3 sm:p-4"> <p class="text-text-muted text-xs">Critical RFQs In Review</p> <p${addAttribute(["text-xl font-semibold mt-1", metrics.criticalCount > 0 ? "text-danger" : ""], "class:list")}>${metrics.criticalCount}</p> </div> ` })}`} ${kpiMode === "status_costing" && renderTemplate`${renderComponent($$result, "Fragment", Fragment, {}, { "default": async ($$result2) => renderTemplate` <div class="bg-surface-card border border-amber-500/30 rounded-lg p-3 sm:p-4"> <p class="text-text-muted text-xs">RFQs In Costing</p> <p class="text-xl font-semibold mt-1 text-amber-400">${metrics.totalRfqs}</p> </div> <div class="bg-surface-card border border-border rounded-lg p-3 sm:p-4"> <p class="text-text-muted text-xs">Costing Value</p> <p class="text-xl font-semibold mt-1">${c(metrics.costingValue)}</p> </div> <div class="bg-surface-card border border-border rounded-lg p-3 sm:p-4"> <p class="text-text-muted text-xs">Pending Reviews</p> <p class="text-xl font-semibold mt-1">${metrics.totalRfqs}</p> </div> <div class="bg-surface-card border border-border rounded-lg p-3 sm:p-4"> <p class="text-text-muted text-xs">Overdue Costing RFQs</p> <p${addAttribute(["text-xl font-semibold mt-1", metrics.overdueCount > 0 ? "text-danger" : ""], "class:list")}>${metrics.overdueCount}</p> </div> <div class="bg-surface-card border border-border rounded-lg p-3 sm:p-4"> <p class="text-text-muted text-xs">Avg Costing Value</p> <p class="text-xl font-semibold mt-1">${c(metrics.totalRfqs > 0 ? Math.round(metrics.costingValue / metrics.totalRfqs) : 0)}</p> </div> ` })}`} ${kpiMode === "status_quote_ready" && renderTemplate`${renderComponent($$result, "Fragment", Fragment, {}, { "default": async ($$result2) => renderTemplate` <div class="bg-surface-card border border-cyan-500/30 rounded-lg p-3 sm:p-4"> <p class="text-text-muted text-xs">Quote Ready RFQs</p> <p class="text-xl font-semibold mt-1 text-cyan-400">${metrics.totalRfqs}</p> </div> <div class="bg-surface-card border border-border rounded-lg p-3 sm:p-4"> <p class="text-text-muted text-xs">Quote Ready Value</p> <p class="text-xl font-semibold mt-1">${c(metrics.quoteReadyValue)}</p> </div> <div class="bg-surface-card border border-border rounded-lg p-3 sm:p-4"> <p class="text-text-muted text-xs">Average RFQ Value</p> <p class="text-xl font-semibold mt-1">${c(metrics.avgRfqValue)}</p> </div> <div class="bg-surface-card border border-border rounded-lg p-3 sm:p-4"> <p class="text-text-muted text-xs">Avg Days Waiting</p> <p class="text-xl font-semibold mt-1">${metrics.avgDaysWaiting} Days</p> </div> <div class="bg-surface-card border border-orange-500/30 rounded-lg p-3 sm:p-4"> <p class="text-text-muted text-xs">High Priority Quote Ready</p> <p${addAttribute(["text-xl font-semibold mt-1", metrics.highPriorityCount > 0 ? "text-orange-400" : ""], "class:list")}>${metrics.highPriorityCount}</p> </div> ` })}`} ${kpiMode === "status_quote_sent" && renderTemplate`${renderComponent($$result, "Fragment", Fragment, {}, { "default": async ($$result2) => renderTemplate` <div class="bg-surface-card border border-indigo-500/30 rounded-lg p-3 sm:p-4"> <p class="text-text-muted text-xs">Quote Sent RFQs</p> <p class="text-xl font-semibold mt-1 text-indigo-400">${metrics.totalRfqs}</p> </div> <div class="bg-surface-card border border-border rounded-lg p-3 sm:p-4"> <p class="text-text-muted text-xs">Quote Sent Value</p> <p class="text-xl font-semibold mt-1">${c(metrics.quoteSentValue)}</p> </div> <div class="bg-surface-card border border-border rounded-lg p-3 sm:p-4"> <p class="text-text-muted text-xs">Avg Days Since Quote</p> <p class="text-xl font-semibold mt-1">${metrics.avgDaysSinceQuote} Days</p> </div> <div class="bg-surface-card border border-border rounded-lg p-3 sm:p-4"> <p class="text-text-muted text-xs">Awaiting Response</p> <p class="text-xl font-semibold mt-1">${metrics.awaitingResponse}</p> </div> <div class="bg-surface-card border border-border rounded-lg p-3 sm:p-4"> <p class="text-text-muted text-xs">Expected Award Value</p> <p class="text-xl font-semibold mt-1">${c(metrics.expectedAwardValue)}</p> </div> ` })}`} ${kpiMode === "status_won" && renderTemplate`${renderComponent($$result, "Fragment", Fragment, {}, { "default": async ($$result2) => renderTemplate` <div class="bg-surface-card border border-success/30 rounded-lg p-3 sm:p-4"> <p class="text-text-muted text-xs">Won RFQs</p> <p class="text-xl font-semibold mt-1 text-success">${metrics.wonCount}</p> </div> <div class="bg-surface-card border border-success/30 rounded-lg p-3 sm:p-4"> <p class="text-text-muted text-xs">Revenue Won</p> <p class="text-xl font-semibold mt-1 text-success">${c(metrics.revenueWon)}</p> </div> <div class="bg-surface-card border border-border rounded-lg p-3 sm:p-4"> <p class="text-text-muted text-xs">Average RFQ Value</p> <p class="text-xl font-semibold mt-1">${c(metrics.avgRfqValue)}</p> </div> <div class="bg-surface-card border border-border rounded-lg p-3 sm:p-4"> <p class="text-text-muted text-xs">Win Rate</p> <p class="text-xl font-semibold mt-1">${metrics.winRate}%</p> </div> <div class="bg-surface-card border border-border rounded-lg p-3 sm:p-4"> <p class="text-text-muted text-xs">Average Lead Time</p> <p class="text-xl font-semibold mt-1">${metrics.avgLeadTime} Days</p> </div> ` })}`} ${kpiMode === "status_lost" && renderTemplate`${renderComponent($$result, "Fragment", Fragment, {}, { "default": async ($$result2) => renderTemplate` <div class="bg-surface-card border border-danger/30 rounded-lg p-3 sm:p-4"> <p class="text-text-muted text-xs">Lost RFQs</p> <p class="text-xl font-semibold mt-1 text-danger">${metrics.lostCount}</p> </div> <div class="bg-surface-card border border-danger/30 rounded-lg p-3 sm:p-4"> <p class="text-text-muted text-xs">Revenue Lost</p> <p class="text-xl font-semibold mt-1 text-danger">${c(metrics.revenueLost)}</p> </div> <div class="bg-surface-card border border-border rounded-lg p-3 sm:p-4"> <p class="text-text-muted text-xs">Average RFQ Value</p> <p class="text-xl font-semibold mt-1">${c(metrics.avgRfqValue)}</p> </div> <div class="bg-surface-card border border-border rounded-lg p-3 sm:p-4"> <p class="text-text-muted text-xs">Loss Rate</p> <p class="text-xl font-semibold mt-1">${metrics.lossRate}%</p> </div> <div class="bg-surface-card border border-border rounded-lg p-3 sm:p-4"> <p class="text-text-muted text-xs">Average Lead Time</p> <p class="text-xl font-semibold mt-1">${metrics.avgLeadTime} Days</p> </div> ` })}`} ${kpiMode === "customer" && renderTemplate`${renderComponent($$result, "Fragment", Fragment, {}, { "default": async ($$result2) => renderTemplate` <div class="bg-surface-card border border-primary/30 rounded-lg p-3 sm:p-4"> <p class="text-text-muted text-xs">Total RFQs</p> <p class="text-xl font-semibold mt-1 text-primary">${metrics.totalRfqs}</p> </div> <div class="bg-surface-card border border-border rounded-lg p-3 sm:p-4"> <p class="text-text-muted text-xs">Active RFQs</p> <p class="text-xl font-semibold mt-1">${metrics.openCount}</p> </div> <div class="bg-surface-card border border-success/30 rounded-lg p-3 sm:p-4"> <p class="text-text-muted text-xs">Won RFQs</p> <p class="text-xl font-semibold mt-1 text-success">${metrics.wonCount}</p> </div> <div class="bg-surface-card border border-border rounded-lg p-3 sm:p-4"> <p class="text-text-muted text-xs">Win Rate</p> <p class="text-xl font-semibold mt-1">${metrics.winRate}%</p> </div> <div class="bg-surface-card border border-border rounded-lg p-3 sm:p-4"> <p class="text-text-muted text-xs">Total Business Value</p> <p class="text-xl font-semibold mt-1">${c(metrics.totalValue)}</p> </div> ` })}`} ${kpiMode === "due_overdue" && renderTemplate`${renderComponent($$result, "Fragment", Fragment, {}, { "default": async ($$result2) => renderTemplate` <div class="bg-surface-card border border-danger/30 rounded-lg p-3 sm:p-4"> <p class="text-text-muted text-xs">Overdue RFQs</p> <p${addAttribute(["text-xl font-semibold mt-1", metrics.totalRfqs > 0 ? "text-danger" : ""], "class:list")}>${metrics.totalRfqs}</p> </div> <div class="bg-surface-card border border-border rounded-lg p-3 sm:p-4"> <p class="text-text-muted text-xs">Overdue Value</p> <p class="text-xl font-semibold mt-1">${c(metrics.overdueValue)}</p> </div> <div class="bg-surface-card border border-border rounded-lg p-3 sm:p-4"> <p class="text-text-muted text-xs">Avg Days Overdue</p> <p class="text-xl font-semibold mt-1">${metrics.avgDaysOverdue} Days</p> </div> <div class="bg-surface-card border border-danger/30 rounded-lg p-3 sm:p-4"> <p class="text-text-muted text-xs">Critical Overdue</p> <p${addAttribute(["text-xl font-semibold mt-1", metrics.criticalOverdue > 0 ? "text-danger" : ""], "class:list")}>${metrics.criticalOverdue}</p> </div> <div class="bg-surface-card border border-border rounded-lg p-3 sm:p-4"> <p class="text-text-muted text-xs">Oldest Overdue</p> <p class="text-xl font-semibold mt-1">${metrics.oldestOverdueDays} Days</p> </div> ` })}`} ${kpiMode === "due_this_week" && renderTemplate`${renderComponent($$result, "Fragment", Fragment, {}, { "default": async ($$result2) => renderTemplate` <div class="bg-surface-card border border-warning/30 rounded-lg p-3 sm:p-4"> <p class="text-text-muted text-xs">Due This Week</p> <p class="text-xl font-semibold mt-1">${metrics.totalRfqs}</p> </div> <div class="bg-surface-card border border-border rounded-lg p-3 sm:p-4"> <p class="text-text-muted text-xs">Overdue RFQs</p> <p${addAttribute(["text-xl font-semibold mt-1", metrics.overdueCount > 0 ? "text-danger" : ""], "class:list")}>${metrics.overdueCount}</p> </div> <div class="bg-surface-card border border-border rounded-lg p-3 sm:p-4"> <p class="text-text-muted text-xs">Avg Days Remaining</p> <p class="text-xl font-semibold mt-1">${metrics.avgDaysRemaining} Days</p> </div> <div class="bg-surface-card border border-border rounded-lg p-3 sm:p-4"> <p class="text-text-muted text-xs">Critical Due RFQs</p> <p${addAttribute(["text-xl font-semibold mt-1", metrics.criticalDue > 0 ? "text-danger" : ""], "class:list")}>${metrics.criticalDue}</p> </div> <div class="bg-surface-card border border-border rounded-lg p-3 sm:p-4"> <p class="text-text-muted text-xs">Due Value</p> <p class="text-xl font-semibold mt-1">${c(metrics.dueValue)}</p> </div> ` })}`} ${kpiMode === "priority" && renderTemplate`${renderComponent($$result, "Fragment", Fragment, {}, { "default": async ($$result2) => renderTemplate` <div class="bg-surface-card border border-orange-500/30 rounded-lg p-3 sm:p-4"> <p class="text-text-muted text-xs">${metrics.totalRfqs === metrics.openCount ? "Total" : "Total"} RFQs</p> <p class="text-xl font-semibold mt-1">${metrics.totalRfqs}</p> </div> <div class="bg-surface-card border border-border rounded-lg p-3 sm:p-4"> <p class="text-text-muted text-xs">Active RFQs</p> <p class="text-xl font-semibold mt-1">${metrics.openCount}</p> </div> <div class="bg-surface-card border border-border rounded-lg p-3 sm:p-4"> <p class="text-text-muted text-xs">Pipeline Value</p> <p class="text-xl font-semibold mt-1">${c(metrics.pipelineValue)}</p> </div> <div class="bg-surface-card border border-border rounded-lg p-3 sm:p-4"> <p class="text-text-muted text-xs">Overdue RFQs</p> <p${addAttribute(["text-xl font-semibold mt-1", metrics.overdueCount > 0 ? "text-danger" : ""], "class:list")}>${metrics.overdueCount}</p> </div> <div class="bg-surface-card border border-border rounded-lg p-3 sm:p-4"> <p class="text-text-muted text-xs">Win Rate</p> <p class="text-xl font-semibold mt-1">${metrics.winRate}%</p> </div> ` })}`} ${kpiMode === "value" && renderTemplate`${renderComponent($$result, "Fragment", Fragment, {}, { "default": async ($$result2) => renderTemplate` <div class="bg-surface-card border border-border rounded-lg p-3 sm:p-4"> <p class="text-text-muted text-xs">RFQ Count</p> <p class="text-xl font-semibold mt-1">${metrics.totalRfqs}</p> </div> <div class="bg-surface-card border border-border rounded-lg p-3 sm:p-4"> <p class="text-text-muted text-xs">Total Value</p> <p class="text-xl font-semibold mt-1">${c(metrics.totalValue)}</p> </div> <div class="bg-surface-card border border-border rounded-lg p-3 sm:p-4"> <p class="text-text-muted text-xs">Average Value</p> <p class="text-xl font-semibold mt-1">${c(metrics.avgValue)}</p> </div> <div class="bg-surface-card border border-border rounded-lg p-3 sm:p-4"> <p class="text-text-muted text-xs">Win Rate</p> <p class="text-xl font-semibold mt-1">${metrics.winRate}%</p> </div> <div class="bg-surface-card border border-border rounded-lg p-3 sm:p-4"> <p class="text-text-muted text-xs">Largest RFQ</p> <p class="text-xl font-semibold mt-1">${c(metrics.largestRfq)}</p> </div> ` })}`} ${kpiMode === "year" && renderTemplate`${renderComponent($$result, "Fragment", Fragment, {}, { "default": async ($$result2) => renderTemplate` <div class="bg-surface-card border border-primary/30 rounded-lg p-3 sm:p-4"> <p class="text-text-muted text-xs">Total RFQs</p> <p class="text-xl font-semibold mt-1 text-primary">${metrics.totalRfqs}</p> </div> <div class="bg-surface-card border border-success/30 rounded-lg p-3 sm:p-4"> <p class="text-text-muted text-xs">Revenue Won</p> <p class="text-xl font-semibold mt-1 text-success">${c(metrics.revenueWon)}</p> </div> <div class="bg-surface-card border border-danger/30 rounded-lg p-3 sm:p-4"> <p class="text-text-muted text-xs">Revenue Lost</p> <p class="text-xl font-semibold mt-1 text-danger">${c(metrics.revenueLost)}</p> </div> <div class="bg-surface-card border border-border rounded-lg p-3 sm:p-4"> <p class="text-text-muted text-xs">Win Rate</p> <p class="text-xl font-semibold mt-1">${metrics.winRate}%</p> </div> <div class="bg-surface-card border border-border rounded-lg p-3 sm:p-4"> <p class="text-text-muted text-xs">Average RFQ Value</p> <p class="text-xl font-semibold mt-1">${c(metrics.avgRfqValue)}</p> </div> ` })}`} ${kpiMode === "default" && renderTemplate`${renderComponent($$result, "Fragment", Fragment, {}, { "default": async ($$result2) => renderTemplate` <a href="/workspace/rfqs?status=open" class="bg-surface-card border border-border rounded-lg p-3 sm:p-4 cursor-pointer hover:border-primary/50 hover:bg-surface-elevated transition-colors"> <p class="text-text-muted text-xs">Total RFQs</p> <p class="text-xl font-semibold mt-1">${metrics.totalRfqs}</p> </a> <div class="bg-surface-card border border-border rounded-lg p-3 sm:p-4"> <p class="text-text-muted text-xs">Pipeline Value</p> <p class="text-xl font-semibold mt-1">${c(metrics.pipelineValue)}</p> </div> <a href="/workspace/rfqs?status=open&due_date=due_this_week" class="bg-surface-card border border-border rounded-lg p-3 sm:p-4 cursor-pointer hover:border-primary/50 hover:bg-surface-elevated transition-colors"> <p class="text-text-muted text-xs">Due This Week</p> <p class="text-xl font-semibold mt-1">${metrics.dueThisWeekCount}</p> </a> <a href="/workspace/rfqs?status=open&due_date=overdue" class="bg-surface-card border border-border rounded-lg p-3 sm:p-4 cursor-pointer hover:border-primary/50 hover:bg-surface-elevated transition-colors"> <p class="text-text-muted text-xs">Open Overdue RFQs</p> <p${addAttribute(["text-xl font-semibold mt-1", metrics.overdueCount > 0 ? "text-danger" : ""], "class:list")}>${metrics.overdueCount}</p> </a> <a${addAttribute(`/workspace/rfqs?status=won&year=${yearFilter || new Date(Date.now() + 5.5 * 36e5).getFullYear()}`, "href")} class="bg-surface-card border border-success/30 rounded-lg p-3 sm:p-4 cursor-pointer hover:border-success/50 hover:bg-surface-elevated transition-colors"> <p class="text-text-muted text-xs">Won This Year</p> <p class="text-xl font-semibold mt-1 text-success">${c(metrics.wonThisYearValue)}</p> </a> ` })}`} </div>`;
}, "C:/Sheet Metal Calculator/src/components/RfqKpiCards.astro", void 0);

const $$Astro = createAstro("https://mfgcal.com");
const prerender = false;
const $$Index = createComponent(async ($$result, $$props, $$slots) => {
  const Astro2 = $$result.createAstro($$Astro, $$props, $$slots);
  Astro2.self = $$Index;
  const user = Astro2.locals.user;
  const can = Astro2.locals.can;
  if (!can("rfqs", "view")) return Astro2.redirect("/workspace/403");
  const db = Astro2.locals.runtime.env.DB;
  const defaultCurrency = (await db.prepare("SELECT default_currency FROM user_settings WHERE user_id = ?").bind(user.id).first())?.default_currency || "INR";
  let inlineError = "";
  if (Astro2.request.method === "POST") {
    const form = await Astro2.request.formData();
    const rfqId = form.get("rfq_id")?.toString();
    const newStatus = form.get("new_status")?.toString();
    if (rfqId && newStatus) {
      const rfq = await db.prepare("SELECT status FROM rfqs WHERE id = ? AND company_id = ?").bind(rfqId, user.company_id).first();
      if (rfq) {
        if (!canTransition(rfq.status, newStatus)) {
          const nextMap = { new: "Reviewing", reviewing: "Costing", costing: "Quote Ready", quote_ready: "Quote Sent", quote_sent: "Won or Lost" };
          inlineError = `Cannot move from "${rfq.status.replace("_", " ")}" to "${newStatus.replace("_", " ")}". Next allowed step: ${nextMap[rfq.status] || "none (terminal status)"}.`;
        } else if (rfq.status === "costing" && newStatus === "quote_ready") {
          const cats = await db.prepare("SELECT * FROM rfq_review_categories WHERE rfq_id = ?").bind(rfqId).all();
          const { validateCostingToQuoteReady } = await import('../../chunks/costing-workflow_D5RpOwL_.mjs');
          const actsByCategory = {};
          for (const c of cats.results) {
            const acts = await db.prepare("SELECT * FROM rfq_review_activities WHERE review_category_id = ?").bind(c.id).all();
            actsByCategory[c.id] = acts.results;
          }
          const check = validateCostingToQuoteReady(cats.results, actsByCategory);
          if (!check.allowed) {
            return Astro2.redirect(`/workspace/rfqs/${rfqId}?costing_blocked=1#costing-dashboard`);
          }
        } else if (rfq.status === "quote_ready" && newStatus === "quote_sent") {
          return Astro2.redirect(`/workspace/rfqs/${rfqId}?fill_commercial=1#commercial-quotation`);
        }
        if (!inlineError) {
          await db.prepare("UPDATE rfqs SET status = ?, updated_at = datetime('now') WHERE id = ? AND company_id = ?").bind(newStatus, rfqId, user.company_id).run();
          await db.prepare("INSERT INTO activity (id, user_id, type, entity_type, entity_id, description) VALUES (?, ?, 'status_changed', 'rfq', ?, ?)").bind(crypto.randomUUID(), user.id, rfqId, `Status changed: ${rfq.status} \u2192 ${newStatus}`).run();
          await logAudit(db, { userId: user.id, userEmail: user.email, action: "rfq.status_changed", entityType: "rfq", entityId: rfqId, oldValue: { status: rfq.status }, newValue: { status: newStatus }, ipAddress: getClientIp(Astro2.request) });
        }
      }
    }
  }
  const statusFilter = Astro2.url.searchParams.get("status") || "";
  const customerFilter = Astro2.url.searchParams.get("customer") || "";
  const rfqDateFilter = Astro2.url.searchParams.get("rfq_date") || "";
  const dueDateFilter = Astro2.url.searchParams.get("due_date") || "";
  const priorityFilter = Astro2.url.searchParams.get("priority") || "";
  const valueFilter = Astro2.url.searchParams.get("value") || "";
  const yearFilter = Astro2.url.searchParams.get("year") || "";
  const fromDate = Astro2.url.searchParams.get("from_date") || "";
  const toDate = Astro2.url.searchParams.get("to_date") || "";
  const search = Astro2.url.searchParams.get("q") || "";
  const page = Math.max(1, parseInt(Astro2.url.searchParams.get("page") || "1"));
  const perPage = [10, 25, 50, 100].includes(Number(Astro2.url.searchParams.get("per_page"))) ? Number(Astro2.url.searchParams.get("per_page")) : 10;
  const today = todayIST();
  let query = "SELECT r.*, c.company_name as customer_name FROM rfqs r LEFT JOIN customers c ON r.customer_id = c.id WHERE r.company_id = ?";
  const params = [user.company_id];
  if (statusFilter) {
    if (statusFilter === "open") {
      query += ` AND ${SQL.active}`;
    } else {
      query += " AND r.status = ?";
      params.push(statusFilter);
    }
  }
  if (customerFilter) {
    if (customerFilter.startsWith("cust-")) {
      query += " AND r.customer_id = ?";
      params.push(customerFilter);
    } else {
      query += " AND c.company_name = ?";
      params.push(customerFilter);
    }
  }
  if (priorityFilter) {
    query += " AND r.priority = ?";
    params.push(priorityFilter);
  }
  if (rfqDateFilter === "today") {
    query += ` AND r.created_at >= ${DATE_NOW_IST}`;
  } else if (rfqDateFilter === "yesterday") {
    query += ` AND date(r.created_at) = date('now','+5 hours','+30 minutes','-1 day')`;
  } else if (rfqDateFilter === "last_7") {
    query += ` AND r.created_at >= date('now','+5 hours','+30 minutes','-7 days')`;
  } else if (rfqDateFilter === "last_30") {
    query += ` AND r.created_at >= date('now','+5 hours','+30 minutes','-30 days')`;
  } else if (rfqDateFilter === "this_month") {
    query += ` AND strftime('%Y-%m', r.created_at) = strftime('%Y-%m', ${DATE_NOW_IST})`;
  } else if (rfqDateFilter === "last_month") {
    query += ` AND strftime('%Y-%m', r.created_at) = strftime('%Y-%m', ${DATE_NOW_IST}, '-1 month')`;
  } else if (rfqDateFilter === "this_quarter") {
    query += ` AND r.created_at >= date(${DATE_NOW_IST}, 'start of month', '-' || ((cast(strftime('%m', ${DATE_NOW_IST}) as integer) - 1) % 3) || ' months')`;
  } else if (rfqDateFilter === "last_quarter") {
    query += ` AND r.created_at >= date(${DATE_NOW_IST}, 'start of month', '-' || (((cast(strftime('%m', ${DATE_NOW_IST}) as integer) - 1) % 3) + 3) || ' months')`;
    query += ` AND r.created_at < date(${DATE_NOW_IST}, 'start of month', '-' || ((cast(strftime('%m', ${DATE_NOW_IST}) as integer) - 1) % 3) || ' months')`;
  } else if (rfqDateFilter === "this_year") {
    query += ` AND strftime('%Y', r.created_at) = strftime('%Y', ${DATE_NOW_IST})`;
  } else if (rfqDateFilter === "last_year") {
    query += ` AND strftime('%Y', r.created_at) = cast(strftime('%Y', ${DATE_NOW_IST}) as integer) - 1`;
  }
  if (yearFilter) {
    query += ` AND strftime('%Y', r.created_at) = ?`;
    params.push(yearFilter);
  }
  if (fromDate) {
    query += ` AND r.created_at >= ?`;
    params.push(fromDate);
  }
  if (toDate) {
    query += ` AND r.created_at <= ? || ' 23:59:59'`;
    params.push(toDate);
  }
  if (dueDateFilter === "overdue") {
    query += ` AND r.due_date < ${DATE_NOW_IST} AND ${SQL.active}`;
  } else if (dueDateFilter === "due_today") {
    query += ` AND r.due_date = ${DATE_NOW_IST} AND ${SQL.active}`;
  } else if (dueDateFilter === "due_tomorrow") {
    query += ` AND r.due_date = date('now','+5 hours','+30 minutes','+1 day') AND ${SQL.active}`;
  } else if (dueDateFilter === "due_this_week") {
    query += ` AND r.due_date BETWEEN ${DATE_NOW_IST} AND date('now','+5 hours','+30 minutes','+7 days') AND ${SQL.active}`;
  } else if (dueDateFilter === "upcoming") {
    query += ` AND r.due_date > ${DATE_NOW_IST} AND ${SQL.active}`;
  }
  if (valueFilter === "0_10k") {
    query += " AND r.estimated_value BETWEEN 0 AND 10000";
  } else if (valueFilter === "10k_50k") {
    query += " AND r.estimated_value BETWEEN 10000 AND 50000";
  } else if (valueFilter === "50k_1L") {
    query += " AND r.estimated_value BETWEEN 50000 AND 100000";
  } else if (valueFilter === "1L_plus") {
    query += " AND r.estimated_value > 100000";
  }
  if (search) {
    query += " AND (r.rfq_number LIKE ? OR r.part_name LIKE ? OR c.company_name LIKE ?)";
    params.push(`%${search}%`, `%${search}%`, `%${search}%`);
  }
  const filteredBase = query;
  const sortParam = Astro2.url.searchParams.get("sort") || "";
  query += sortParam === "value" ? " ORDER BY r.estimated_value DESC" : " ORDER BY r.created_at DESC";
  const countQuery = filteredBase.replace(/SELECT r\.\*, c\.company_name as customer_name/, "SELECT COUNT(*) as total");
  const countResult = await db.prepare(countQuery).bind(...params).first();
  const totalRfqs = countResult?.total || 0;
  const totalPages = Math.ceil(totalRfqs / perPage);
  const currentPage = Math.min(page, Math.max(1, totalPages));
  const offset = (currentPage - 1) * perPage;
  query += " LIMIT ? OFFSET ?";
  const rfqs = await db.prepare(query).bind(...params, perPage, offset).all();
  const kpiBase = filteredBase.replace(/SELECT r\.\*, c\.company_name as customer_name/, "SELECT COUNT(*) as cnt");
  const kpiSum = filteredBase.replace(/SELECT r\.\*, c\.company_name as customer_name/, "SELECT SUM(r.estimated_value) as v");
  const kpiAvg = filteredBase.replace(/SELECT r\.\*, c\.company_name as customer_name/, "SELECT AVG(r.estimated_value) as v");
  const kpiMax = filteredBase.replace(/SELECT r\.\*, c\.company_name as customer_name/, "SELECT MAX(r.estimated_value) as v");
  function buildCounterStatusQuery(targetStatus) {
    let q = "SELECT COUNT(*) as cnt FROM rfqs r LEFT JOIN customers c ON r.customer_id = c.id WHERE r.company_id = ? AND r.status = ?";
    const p = [user.company_id, targetStatus];
    if (customerFilter) {
      if (customerFilter.startsWith("cust-")) {
        q += " AND r.customer_id = ?";
        p.push(customerFilter);
      } else {
        q += " AND c.company_name = ?";
        p.push(customerFilter);
      }
    }
    if (priorityFilter) {
      q += " AND r.priority = ?";
      p.push(priorityFilter);
    }
    if (yearFilter) {
      q += " AND strftime('%Y', r.created_at) = ?";
      p.push(yearFilter);
    }
    if (search) {
      q += " AND (r.rfq_number LIKE ? OR r.part_name LIKE ? OR c.company_name LIKE ?)";
      p.push(`%${search}%`, `%${search}%`, `%${search}%`);
    }
    return { q, p };
  }
  let kpiMode = "default";
  if (dueDateFilter === "overdue") kpiMode = "due_overdue";
  else if (dueDateFilter === "due_this_week" || dueDateFilter === "due_today" || dueDateFilter === "due_tomorrow") kpiMode = "due_this_week";
  else if (dueDateFilter === "upcoming") kpiMode = "due_this_week";
  else if (statusFilter === "open" || statusFilter === "new") kpiMode = "status_open";
  else if (statusFilter === "reviewing") kpiMode = "status_reviewing";
  else if (statusFilter === "costing") kpiMode = "status_costing";
  else if (statusFilter === "quote_ready") kpiMode = "status_quote_ready";
  else if (statusFilter === "quote_sent") kpiMode = "status_quote_sent";
  else if (statusFilter === "won") kpiMode = "status_won";
  else if (statusFilter === "lost") kpiMode = "status_lost";
  else if (customerFilter) kpiMode = "customer";
  else if (yearFilter) kpiMode = "year";
  else if (priorityFilter) kpiMode = "priority";
  else if (valueFilter) kpiMode = "value";
  let metrics = {};
  if (kpiMode === "status_open") {
    const [kpiOverdue, kpiDueWeek, kpiPipe, kpiWonYear] = await Promise.all([
      db.prepare(kpiBase + ` AND r.due_date < ${DATE_NOW_IST} AND ${SQL.active}`).bind(...params).first(),
      db.prepare(kpiBase + ` AND r.due_date BETWEEN ${DATE_NOW_IST} AND date('now','+5 hours','+30 minutes','+7 days') AND ${SQL.active}`).bind(...params).first(),
      db.prepare(kpiSum + ` AND ${SQL.active}`).bind(...params).first(),
      db.prepare("SELECT SUM(estimated_value) as v FROM rfqs WHERE company_id = ? AND status = 'won' AND strftime('%Y', updated_at) = ?").bind(user.company_id, new Date(Date.now() + 5.5 * 36e5).getFullYear().toString()).first()
    ]);
    metrics = { totalRfqs, pipelineValue: Number(kpiPipe?.v) || 0, dueThisWeekCount: kpiDueWeek?.cnt || 0, overdueCount: kpiOverdue?.cnt || 0, wonThisYearValue: Number(kpiWonYear?.v) || 0 };
  } else if (kpiMode === "status_reviewing") {
    const [kpiOverdue, kpiCritical, kpiAvgAge] = await Promise.all([
      db.prepare(kpiBase + ` AND r.due_date < ${DATE_NOW_IST}`).bind(...params).first(),
      db.prepare(kpiBase + ` AND r.priority = 'critical'`).bind(...params).first(),
      db.prepare(filteredBase.replace(/SELECT r\.\*, c\.company_name as customer_name/, `SELECT AVG(julianday(${DATE_NOW_IST}) - julianday(r.created_at)) as d`)).bind(...params).first()
    ]);
    metrics = { totalRfqs, overdueCount: kpiOverdue?.cnt || 0, avgAge: Math.round(Number(kpiAvgAge?.d) || 0), criticalCount: kpiCritical?.cnt || 0 };
  } else if (kpiMode === "status_costing") {
    const [kpiVal, kpiOverdue] = await Promise.all([
      db.prepare(kpiSum).bind(...params).first(),
      db.prepare(kpiBase + ` AND r.due_date < ${DATE_NOW_IST}`).bind(...params).first()
    ]);
    metrics = { totalRfqs, costingValue: Number(kpiVal?.v) || 0, overdueCount: kpiOverdue?.cnt || 0 };
  } else if (kpiMode === "status_quote_ready") {
    const [kpiVal, kpiAvgVal, kpiAvgWait, kpiHighPri] = await Promise.all([
      db.prepare(kpiSum).bind(...params).first(),
      db.prepare(kpiAvg).bind(...params).first(),
      db.prepare(filteredBase.replace(/SELECT r\.\*, c\.company_name as customer_name/, `SELECT AVG(julianday(${DATE_NOW_IST}) - julianday(r.updated_at)) as d`)).bind(...params).first(),
      db.prepare(kpiBase + ` AND r.priority IN ('high','critical')`).bind(...params).first()
    ]);
    metrics = { totalRfqs, quoteReadyValue: Number(kpiVal?.v) || 0, avgRfqValue: Math.round(Number(kpiAvgVal?.v) || 0), avgDaysWaiting: Math.round(Number(kpiAvgWait?.d) || 0), highPriorityCount: kpiHighPri?.cnt || 0 };
  } else if (kpiMode === "status_quote_sent") {
    const [kpiVal, kpiAvgDays, kpiAwait] = await Promise.all([
      db.prepare(kpiSum).bind(...params).first(),
      db.prepare(filteredBase.replace(/SELECT r\.\*, c\.company_name as customer_name/, `SELECT AVG(julianday(${DATE_NOW_IST}) - julianday(r.updated_at)) as d`)).bind(...params).first(),
      db.prepare(kpiBase).bind(...params).first()
    ]);
    metrics = { totalRfqs, quoteSentValue: Number(kpiVal?.v) || 0, avgDaysSinceQuote: Math.round(Number(kpiAvgDays?.d) || 0), awaitingResponse: kpiAwait?.cnt || 0, expectedAwardValue: Number(kpiVal?.v) || 0 };
  } else if (kpiMode === "status_won") {
    const kpiLeadQ = filteredBase.replace(/SELECT r\.\*, c\.company_name as customer_name/, "SELECT AVG(julianday(r.updated_at) - julianday(r.created_at)) as d") + " AND r.updated_at != r.created_at";
    const lost = buildCounterStatusQuery("lost");
    const [kpiRevenue, kpiLeadTime, kpiLost] = await Promise.all([
      db.prepare(kpiSum).bind(...params).first(),
      db.prepare(kpiLeadQ).bind(...params).first(),
      db.prepare(lost.q).bind(...lost.p).first()
    ]);
    const wonCount = totalRfqs;
    const lostCount = kpiLost?.cnt || 0;
    const revenueWon = Number(kpiRevenue?.v) || 0;
    metrics = { wonCount, revenueWon, avgRfqValue: wonCount > 0 ? Math.round(revenueWon / wonCount) : 0, winRate: wonCount + lostCount > 0 ? Math.round(wonCount / (wonCount + lostCount) * 100) : 0, avgLeadTime: Math.round(Number(kpiLeadTime?.d) || 0) };
  } else if (kpiMode === "status_lost") {
    const kpiLeadQ = filteredBase.replace(/SELECT r\.\*, c\.company_name as customer_name/, "SELECT AVG(julianday(r.updated_at) - julianday(r.created_at)) as d") + " AND r.updated_at != r.created_at";
    const won = buildCounterStatusQuery("won");
    const [kpiRevenue, kpiLeadTime, kpiWon] = await Promise.all([
      db.prepare(kpiSum).bind(...params).first(),
      db.prepare(kpiLeadQ).bind(...params).first(),
      db.prepare(won.q).bind(...won.p).first()
    ]);
    const lostCount = totalRfqs;
    const wonCount = kpiWon?.cnt || 0;
    const revenueLost = Number(kpiRevenue?.v) || 0;
    metrics = { lostCount, revenueLost, avgRfqValue: lostCount > 0 ? Math.round(revenueLost / lostCount) : 0, lossRate: wonCount + lostCount > 0 ? Math.round(lostCount / (wonCount + lostCount) * 100) : 0, avgLeadTime: Math.round(Number(kpiLeadTime?.d) || 0) };
  } else if (kpiMode === "customer") {
    const wonQ = buildCounterStatusQuery("won");
    const [kpiOpen, kpiWon, kpiVal, kpiWonVal] = await Promise.all([
      db.prepare(kpiBase + ` AND ${SQL.active}`).bind(...params).first(),
      db.prepare(wonQ.q).bind(...wonQ.p).first(),
      db.prepare(kpiSum).bind(...params).first(),
      db.prepare(wonQ.q.replace("SELECT COUNT(*) as cnt", "SELECT SUM(r.estimated_value) as v")).bind(...wonQ.p).first()
    ]);
    const lostQ = buildCounterStatusQuery("lost");
    const kpiLost = await db.prepare(lostQ.q).bind(...lostQ.p).first();
    const wonCnt = kpiWon?.cnt || 0;
    const lostCnt = kpiLost?.cnt || 0;
    metrics = { totalRfqs, openCount: kpiOpen?.cnt || 0, wonCount: wonCnt, winRate: wonCnt + lostCnt > 0 ? Math.round(wonCnt / (wonCnt + lostCnt) * 100) : 0, totalValue: Number(kpiVal?.v) || 0 };
  } else if (kpiMode === "due_overdue") {
    const [kpiVal, kpiCritical, kpiAvgDays, kpiOldest] = await Promise.all([
      db.prepare(kpiSum).bind(...params).first(),
      db.prepare(kpiBase + ` AND r.priority = 'critical'`).bind(...params).first(),
      db.prepare(filteredBase.replace(/SELECT r\.\*, c\.company_name as customer_name/, `SELECT AVG(julianday(${DATE_NOW_IST}) - julianday(r.due_date)) as d`)).bind(...params).first(),
      db.prepare(filteredBase.replace(/SELECT r\.\*, c\.company_name as customer_name/, `SELECT MAX(julianday(${DATE_NOW_IST}) - julianday(r.due_date)) as d`)).bind(...params).first()
    ]);
    metrics = { totalRfqs, overdueValue: Number(kpiVal?.v) || 0, avgDaysOverdue: Math.round(Number(kpiAvgDays?.d) || 0), criticalOverdue: kpiCritical?.cnt || 0, oldestOverdueDays: Math.round(Number(kpiOldest?.d) || 0) };
  } else if (kpiMode === "due_this_week") {
    const [kpiOverdue, kpiCritical, kpiVal, kpiAvgRemain] = await Promise.all([
      db.prepare(kpiBase + ` AND r.due_date < ${DATE_NOW_IST} AND ${SQL.active}`).bind(...params).first(),
      db.prepare(kpiBase + ` AND r.priority IN ('critical','high')`).bind(...params).first(),
      db.prepare(kpiSum).bind(...params).first(),
      db.prepare(filteredBase.replace(/SELECT r\.\*, c\.company_name as customer_name/, `SELECT AVG(julianday(r.due_date) - julianday(${DATE_NOW_IST})) as d`)).bind(...params).first()
    ]);
    metrics = { totalRfqs, overdueCount: kpiOverdue?.cnt || 0, avgDaysRemaining: Math.max(0, Math.round(Number(kpiAvgRemain?.d) || 0)), criticalDue: kpiCritical?.cnt || 0, dueValue: Number(kpiVal?.v) || 0 };
  } else if (kpiMode === "priority") {
    const [kpiOpen, kpiVal, kpiOverdue, kpiWon, kpiLost] = await Promise.all([
      db.prepare(kpiBase + ` AND ${SQL.active}`).bind(...params).first(),
      db.prepare(kpiSum + ` AND ${SQL.active}`).bind(...params).first(),
      db.prepare(kpiBase + ` AND r.due_date < ${DATE_NOW_IST} AND ${SQL.active}`).bind(...params).first(),
      db.prepare(kpiBase + ` AND r.status = 'won'`).bind(...params).first(),
      db.prepare(kpiBase + ` AND r.status = 'lost'`).bind(...params).first()
    ]);
    const w = kpiWon?.cnt || 0;
    const l = kpiLost?.cnt || 0;
    metrics = { totalRfqs, openCount: kpiOpen?.cnt || 0, pipelineValue: Number(kpiVal?.v) || 0, overdueCount: kpiOverdue?.cnt || 0, winRate: w + l > 0 ? Math.round(w / (w + l) * 100) : 0 };
  } else if (kpiMode === "value") {
    const [kpiVal, kpiAvgVal, kpiMaxVal, kpiWon, kpiLost] = await Promise.all([
      db.prepare(kpiSum).bind(...params).first(),
      db.prepare(kpiAvg).bind(...params).first(),
      db.prepare(kpiMax).bind(...params).first(),
      db.prepare(kpiBase + ` AND r.status = 'won'`).bind(...params).first(),
      db.prepare(kpiBase + ` AND r.status = 'lost'`).bind(...params).first()
    ]);
    const w = kpiWon?.cnt || 0;
    const l = kpiLost?.cnt || 0;
    metrics = { totalRfqs, totalValue: Number(kpiVal?.v) || 0, avgValue: Math.round(Number(kpiAvgVal?.v) || 0), winRate: w + l > 0 ? Math.round(w / (w + l) * 100) : 0, largestRfq: Number(kpiMaxVal?.v) || 0 };
  } else if (kpiMode === "year") {
    const [kpiVal, kpiWonVal, kpiLostVal, kpiWon, kpiLost] = await Promise.all([
      db.prepare(kpiSum).bind(...params).first(),
      db.prepare(kpiSum + ` AND r.status = 'won'`).bind(...params).first(),
      db.prepare(kpiSum + ` AND r.status = 'lost'`).bind(...params).first(),
      db.prepare(kpiBase + ` AND r.status = 'won'`).bind(...params).first(),
      db.prepare(kpiBase + ` AND r.status = 'lost'`).bind(...params).first()
    ]);
    const w = kpiWon?.cnt || 0;
    const l = kpiLost?.cnt || 0;
    metrics = { totalRfqs, revenueWon: Number(kpiWonVal?.v) || 0, revenueLost: Number(kpiLostVal?.v) || 0, winRate: w + l > 0 ? Math.round(w / (w + l) * 100) : 0, avgRfqValue: totalRfqs > 0 ? Math.round((Number(kpiVal?.v) || 0) / totalRfqs) : 0 };
  } else {
    const wonYearStr = new Date(Date.now() + 5.5 * 36e5).getFullYear().toString();
    const [kpiOverdue, kpiDueThisWeek, kpiPipeline, kpiWonThisYear] = await Promise.all([
      db.prepare(kpiBase + ` AND r.due_date < ${DATE_NOW_IST} AND ${SQL.active}`).bind(...params).first(),
      db.prepare(kpiBase + ` AND r.due_date BETWEEN ${DATE_NOW_IST} AND date('now','+5 hours','+30 minutes','+7 days') AND ${SQL.active}`).bind(...params).first(),
      db.prepare(kpiSum + ` AND ${SQL.active}`).bind(...params).first(),
      db.prepare("SELECT SUM(estimated_value) as v FROM rfqs WHERE company_id = ? AND status = 'won' AND strftime('%Y', updated_at) = ?").bind(user.company_id, wonYearStr).first()
    ]);
    metrics = { totalRfqs, overdueCount: kpiOverdue?.cnt || 0, dueThisWeekCount: kpiDueThisWeek?.cnt || 0, pipelineValue: Number(kpiPipeline?.v) || 0, wonThisYearValue: Number(kpiWonThisYear?.v) || 0 };
  }
  const customersResult = await db.prepare("SELECT DISTINCT c.company_name FROM rfqs r JOIN customers c ON r.customer_id = c.id WHERE r.company_id = ? AND c.company_name IS NOT NULL ORDER BY c.company_name").bind(user.company_id).all();
  const customers = customersResult.results.map((c) => c.company_name);
  let customerDisplayName = customerFilter;
  if (customerFilter.startsWith("cust-")) {
    const cust = await db.prepare("SELECT company_name FROM customers WHERE id = ? AND company_id = ?").bind(customerFilter, user.company_id).first();
    if (cust) customerDisplayName = cust.company_name;
  }
  const yearsResult = await db.prepare("SELECT DISTINCT strftime('%Y', created_at) as yr FROM rfqs WHERE company_id = ? ORDER BY yr DESC").bind(user.company_id).all();
  const years = yearsResult.results.map((y) => y.yr).filter(Boolean);
  const hasFilters = !!(statusFilter || customerFilter || rfqDateFilter || dueDateFilter || priorityFilter || valueFilter || yearFilter || fromDate || toDate);
  function getSmartLabel() {
    if (statusFilter) return `${statusFilter.replace("_", " ")} RFQs`;
    if (customerFilter) return `${customerDisplayName} RFQs`;
    if (dueDateFilter === "overdue") return "Overdue RFQs";
    if (dueDateFilter === "due_today") return "Due Today";
    if (dueDateFilter === "due_this_week") return "Due This Week";
    return "Total RFQs";
  }
  getSmartLabel();
  const activeChips = [];
  if (statusFilter) activeChips.push({ label: `Status: ${statusFilter.replace("_", " ")}`, key: "status", value: statusFilter });
  if (customerFilter) activeChips.push({ label: `Customer: ${customerDisplayName}`, key: "customer", value: customerFilter });
  if (rfqDateFilter) {
    const rfqDateLabels = { today: "Today", yesterday: "Yesterday", last_7: "Last 7 Days", last_30: "Last 30 Days", this_month: "This Month", last_month: "Last Month", this_quarter: "This Quarter", last_quarter: "Last Quarter", this_year: "This Year", last_year: "Last Year", all_time: "All Time" };
    activeChips.push({ label: `RFQ Date: ${rfqDateLabels[rfqDateFilter] || rfqDateFilter}`, key: "rfq_date", value: rfqDateFilter });
  }
  if (dueDateFilter) {
    const dueDateLabels = { overdue: "Overdue", due_today: "Due Today", due_tomorrow: "Due Tomorrow", due_this_week: "Due This Week", upcoming: "Upcoming" };
    activeChips.push({ label: `Due Date: ${dueDateLabels[dueDateFilter] || dueDateFilter}`, key: "due_date", value: dueDateFilter });
  }
  if (priorityFilter) activeChips.push({ label: `Priority: ${priorityFilter}`, key: "priority", value: priorityFilter });
  if (valueFilter) {
    const valueLabels = { "0_10k": "\u20B90\u201310k", "10k_50k": "\u20B910k\u201350k", "50k_1L": "\u20B950k\u20131L", "1L_plus": "\u20B91L+" };
    activeChips.push({ label: `Value: ${valueLabels[valueFilter] || valueFilter}`, key: "value", value: valueFilter });
  }
  if (yearFilter) activeChips.push({ label: `Year: ${yearFilter}`, key: "year", value: yearFilter });
  if (fromDate) activeChips.push({ label: `From: ${fromDate}`, key: "from_date", value: fromDate });
  if (toDate) activeChips.push({ label: `To: ${toDate}`, key: "to_date", value: toDate });
  function removeFilterUrl(key) {
    const params2 = new URLSearchParams(Astro2.url.searchParams);
    params2.delete(key);
    const qs = params2.toString();
    return `/workspace/rfqs${qs ? "?" + qs : ""}`;
  }
  function clearAllUrl() {
    return "/workspace/rfqs";
  }
  function paginationUrl(p, pp) {
    const params2 = new URLSearchParams(Astro2.url.searchParams);
    params2.set("page", String(p));
    const qs = params2.toString();
    return `/workspace/rfqs?${qs}`;
  }
  function getPageNumbers(current, total) {
    if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
    const pages = [1];
    if (current > 3) pages.push("...");
    for (let i = Math.max(2, current - 1); i <= Math.min(total - 1, current + 1); i++) pages.push(i);
    if (current < total - 2) pages.push("...");
    pages.push(total);
    return pages;
  }
  const pageNumbers = getPageNumbers(currentPage, totalPages);
  const showFrom = totalRfqs === 0 ? 0 : offset + 1;
  const showTo = Math.min(offset + perPage, totalRfqs);
  const priorityColors = {
    low: "text-text-muted",
    medium: "text-warning",
    high: "text-orange-400",
    critical: "text-danger"
  };
  return renderTemplate`${renderComponent($$result, "WorkspaceLayout", $$WorkspaceLayout, { "title": "RFQs", "user": user }, { "default": async ($$result2) => renderTemplate` ${maybeRenderHead()}<div class="space-y-4 sm:space-y-6"> <!-- Header --> <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"> <div> <h1 class="heading-1-workspace">RFQ Tracker</h1> <p class="text-text-muted text-sm mt-1">${totalRfqs} RFQ${totalRfqs !== 1 ? "s" : ""}${hasFilters ? " (filtered)" : ""}</p> </div> <div class="flex gap-2"> <a href="/workspace/rfqs/pipeline" class="inline-flex items-center gap-2 px-4 py-2.5 border border-border rounded-lg text-sm hover:bg-surface-card transition-colors"> <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><rect x="1" y="3" width="6" height="18" rx="1"></rect><rect x="9" y="8" width="6" height="13" rx="1"></rect><rect x="17" y="5" width="6" height="16" rx="1"></rect></svg>
Pipeline
</a> <a href="/workspace/rfqs/new" class="inline-flex items-center gap-2 px-4 py-2.5 bg-primary hover:bg-primary-hover text-white rounded-lg text-sm font-medium transition-colors"> <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M12 5v14M5 12h14"></path></svg>
New RFQ
</a> </div> </div> <!-- Dashboard Summary (reactive to filters) --> ${renderComponent($$result2, "RfqKpiCards", $$RfqKpiCards, { "kpiMode": kpiMode, "metrics": metrics, "defaultCurrency": defaultCurrency, "yearFilter": yearFilter })} <!-- Filter Bar (Dropdowns) --> <div class="bg-surface-card border border-border rounded-lg p-3"> <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-2"> <!-- Status --> <select id="filter-status" class="w-full px-3 py-2 pr-7 bg-surface border border-border rounded-lg text-xs focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors appearance-none cursor-pointer" data-key="status"> <option value="">Status</option> <option value="open"${addAttribute(statusFilter === "open", "selected")}>All Active</option> <option value="new"${addAttribute(statusFilter === "new", "selected")}>New</option> <option value="reviewing"${addAttribute(statusFilter === "reviewing", "selected")}>Reviewing</option> <option value="costing"${addAttribute(statusFilter === "costing", "selected")}>Costing</option> <option value="quote_ready"${addAttribute(statusFilter === "quote_ready", "selected")}>Quote Ready</option> <option value="quote_sent"${addAttribute(statusFilter === "quote_sent", "selected")}>Quote Sent</option> <option value="won"${addAttribute(statusFilter === "won", "selected")}>Won</option> <option value="lost"${addAttribute(statusFilter === "lost", "selected")}>Lost</option> </select> <!-- Customer --> <select id="filter-customer" class="w-full px-3 py-2 pr-7 bg-surface border border-border rounded-lg text-xs focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors appearance-none cursor-pointer" data-key="customer"> <option value="">Customer</option> ${customers.map((c) => renderTemplate`<option${addAttribute(c, "value")}${addAttribute(customerFilter === c, "selected")}>${c}</option>`)} </select> <!-- RFQ Date --> <select id="filter-rfq-date" class="w-full px-3 py-2 pr-7 bg-surface border border-border rounded-lg text-xs focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors appearance-none cursor-pointer" data-key="rfq_date"> <option value="">RFQ Date</option> <option value="today"${addAttribute(rfqDateFilter === "today", "selected")}>Today</option> <option value="yesterday"${addAttribute(rfqDateFilter === "yesterday", "selected")}>Yesterday</option> <option value="last_7"${addAttribute(rfqDateFilter === "last_7", "selected")}>Last 7 Days</option> <option value="last_30"${addAttribute(rfqDateFilter === "last_30", "selected")}>Last 30 Days</option> <option value="this_month"${addAttribute(rfqDateFilter === "this_month", "selected")}>This Month</option> <option value="last_month"${addAttribute(rfqDateFilter === "last_month", "selected")}>Last Month</option> <option value="this_quarter"${addAttribute(rfqDateFilter === "this_quarter", "selected")}>This Quarter</option> <option value="last_quarter"${addAttribute(rfqDateFilter === "last_quarter", "selected")}>Last Quarter</option> <option value="this_year"${addAttribute(rfqDateFilter === "this_year", "selected")}>This Year</option> <option value="last_year"${addAttribute(rfqDateFilter === "last_year", "selected")}>Last Year</option> <option value="all_time"${addAttribute(rfqDateFilter === "all_time", "selected")}>All Time</option> </select> <!-- Year --> <select id="filter-year" class="w-full px-3 py-2 pr-7 bg-surface border border-border rounded-lg text-xs focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors appearance-none cursor-pointer" data-key="year"> <option value="">Year</option> ${years.map((y) => renderTemplate`<option${addAttribute(y, "value")}${addAttribute(yearFilter === y, "selected")}>${y}</option>`)} </select> <!-- Due Date --> <select id="filter-due-date" class="w-full px-3 py-2 pr-7 bg-surface border border-border rounded-lg text-xs focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors appearance-none cursor-pointer" data-key="due_date"> <option value="">Due Date</option> <option value="overdue"${addAttribute(dueDateFilter === "overdue", "selected")}>Overdue</option> <option value="due_today"${addAttribute(dueDateFilter === "due_today", "selected")}>Due Today</option> <option value="due_tomorrow"${addAttribute(dueDateFilter === "due_tomorrow", "selected")}>Due Tomorrow</option> <option value="due_this_week"${addAttribute(dueDateFilter === "due_this_week", "selected")}>Due This Week</option> <option value="upcoming"${addAttribute(dueDateFilter === "upcoming", "selected")}>Upcoming</option> </select> <!-- Priority --> <select id="filter-priority" class="w-full px-3 py-2 pr-7 bg-surface border border-border rounded-lg text-xs focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors appearance-none cursor-pointer" data-key="priority"> <option value="">Priority</option> <option value="critical"${addAttribute(priorityFilter === "critical", "selected")}>Critical</option> <option value="high"${addAttribute(priorityFilter === "high", "selected")}>High</option> <option value="medium"${addAttribute(priorityFilter === "medium", "selected")}>Medium</option> <option value="low"${addAttribute(priorityFilter === "low", "selected")}>Low</option> </select> <!-- Value --> <select id="filter-value" class="w-full px-3 py-2 pr-7 bg-surface border border-border rounded-lg text-xs focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors appearance-none cursor-pointer" data-key="value"> <option value="">Value</option> <option value="0_10k"${addAttribute(valueFilter === "0_10k", "selected")}>₹0–10k</option> <option value="10k_50k"${addAttribute(valueFilter === "10k_50k", "selected")}>₹10k–50k</option> <option value="50k_1L"${addAttribute(valueFilter === "50k_1L", "selected")}>₹50k–1L</option> <option value="1L_plus"${addAttribute(valueFilter === "1L_plus", "selected")}>₹1L+</option> </select> </div> <!-- Advanced Search (collapsed) --> <details class="mt-3"${addAttribute(!!(fromDate || toDate), "open")}> <summary class="text-xs text-text-muted cursor-pointer hover:text-text transition-colors select-none">Advanced Search</summary> <div class="mt-2 space-y-2"> <!-- Custom Date Range --> <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 items-end"> <div> <label for="from-date" class="text-xs text-text-muted block mb-1">From Date</label> <input type="date" id="from-date"${addAttribute(fromDate, "value")} class="w-full px-3 py-2 bg-surface border border-border rounded-lg text-xs focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors"> </div> <div> <label for="to-date" class="text-xs text-text-muted block mb-1">To Date</label> <input type="date" id="to-date"${addAttribute(toDate, "value")} class="w-full px-3 py-2 bg-surface border border-border rounded-lg text-xs focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors"> </div> <button id="apply-date-range" class="px-3 py-2 bg-primary hover:bg-primary-hover text-white rounded-lg text-xs font-medium transition-colors">Apply Range</button> ${(fromDate || toDate) && renderTemplate`<button id="clear-date-range" class="px-3 py-2 border border-border hover:bg-surface-card rounded-lg text-xs transition-colors">Clear Range</button>`} </div> <!-- Text Search --> <form method="GET" class="relative"> <svg class="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"></circle><path d="M21 21l-4.35-4.35"></path></svg> <input type="text" name="q"${addAttribute(search, "value")} placeholder="Search by RFQ#, part name, customer..." class="w-full pl-10 pr-4 py-2 bg-surface border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors"> ${statusFilter && renderTemplate`<input type="hidden" name="status"${addAttribute(statusFilter, "value")}>`} ${customerFilter && renderTemplate`<input type="hidden" name="customer"${addAttribute(customerFilter, "value")}>`} ${rfqDateFilter && renderTemplate`<input type="hidden" name="rfq_date"${addAttribute(rfqDateFilter, "value")}>`} ${dueDateFilter && renderTemplate`<input type="hidden" name="due_date"${addAttribute(dueDateFilter, "value")}>`} ${priorityFilter && renderTemplate`<input type="hidden" name="priority"${addAttribute(priorityFilter, "value")}>`} ${valueFilter && renderTemplate`<input type="hidden" name="value"${addAttribute(valueFilter, "value")}>`} ${yearFilter && renderTemplate`<input type="hidden" name="year"${addAttribute(yearFilter, "value")}>`} ${fromDate && renderTemplate`<input type="hidden" name="from_date"${addAttribute(fromDate, "value")}>`} ${toDate && renderTemplate`<input type="hidden" name="to_date"${addAttribute(toDate, "value")}>`} </form> </div> </details> </div> <!-- Filter Chips --> ${activeChips.length > 0 && renderTemplate`<div class="flex flex-wrap items-center gap-2"> ${activeChips.map((chip) => renderTemplate`<a${addAttribute(removeFilterUrl(chip.key), "href")} class="inline-flex items-center gap-1 px-2.5 py-1 bg-primary/10 border border-primary/30 rounded-full text-xs text-primary hover:bg-primary/20 transition-colors capitalize"> ${chip.label} <svg class="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M6 18L18 6M6 6l12 12"></path></svg> </a>`)} <a${addAttribute(clearAllUrl(), "href")} class="text-xs text-text-muted hover:text-danger transition-colors">Clear All</a> </div>`}  ${inlineError && renderTemplate`<div class="px-4 py-3 bg-danger/10 border border-danger/30 text-danger rounded-lg text-sm"> ${inlineError} </div>`} <!-- RFQ List --> ${rfqs.results.length === 0 ? renderTemplate`<div class="text-center py-16 bg-surface-card border border-border rounded-xl"> <div class="w-16 h-16 bg-surface-elevated rounded-full flex items-center justify-center mx-auto mb-4"> <svg class="w-8 h-8 text-text-muted" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5"><path d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"></path></svg> </div> <p class="text-text-muted">${hasFilters || search ? "No RFQs match your filters." : "No RFQs yet."}</p> ${!hasFilters && !search && renderTemplate`<a href="/workspace/rfqs/new" class="inline-block mt-3 text-sm text-primary hover:underline">Create your first RFQ →</a>`} </div>` : renderTemplate`${renderComponent($$result2, "Fragment", Fragment, {}, { "default": async ($$result3) => renderTemplate`<div class="space-y-3 lg:hidden"> ${rfqs.results.map((r) => renderTemplate`<div class="bg-surface-card border border-border rounded-lg p-4 hover:border-primary/50 transition-colors"> <div class="flex items-start justify-between gap-2"> <a${addAttribute(`/workspace/rfqs/${r.id}`, "href")} class="min-w-0"> <p class="font-medium text-primary text-sm">${r.rfq_number}</p> <p class="text-sm truncate mt-0.5">${r.part_name || "\u2014"}</p> </a> <form method="POST" onclick="event.stopPropagation()"> <input type="hidden" name="rfq_id"${addAttribute(r.id, "value")}> <select name="new_status" onchange="this.form.submit()"${addAttribute(["text-[11px] font-medium rounded-md px-2 py-0.5 pr-5 cursor-pointer appearance-none transition-all hover:ring-2 hover:ring-primary/40 focus:outline-none focus:ring-2 focus:ring-primary", r.status === "new" ? "bg-blue-500/15 text-blue-400 border border-blue-500/30" : r.status === "reviewing" ? "bg-purple-500/15 text-purple-400 border border-purple-500/30" : r.status === "costing" ? "bg-amber-500/15 text-amber-400 border border-amber-500/30" : r.status === "quote_ready" ? "bg-cyan-500/15 text-cyan-400 border border-cyan-500/30" : r.status === "quote_sent" ? "bg-indigo-500/15 text-indigo-400 border border-indigo-500/30" : r.status === "won" ? "bg-green-500/15 text-green-400 border border-green-500/30" : r.status === "lost" ? "bg-red-500/15 text-red-400 border border-red-500/30" : "bg-gray-500/15 text-gray-400 border border-gray-500/30"], "class:list")} style="background-image:url('data:image/svg+xml,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%2210%22 height=%2210%22 viewBox=%220 0 24 24%22 fill=%22none%22 stroke=%22%239ca3af%22 stroke-width=%222%22><path d=%22M6 9l6 6 6-6%22/></svg>');background-repeat:no-repeat;background-position:right 3px center;"> <option value="new"${addAttribute(r.status === "new", "selected")}>New</option> <option value="reviewing"${addAttribute(r.status === "reviewing", "selected")}>Reviewing</option> <option value="costing"${addAttribute(r.status === "costing", "selected")}>Costing</option> <option value="quote_ready"${addAttribute(r.status === "quote_ready", "selected")}>Quote Ready</option> <option value="quote_sent"${addAttribute(r.status === "quote_sent", "selected")}>Quote Sent</option> <option value="won"${addAttribute(r.status === "won", "selected")}>Won</option> <option value="lost"${addAttribute(r.status === "lost", "selected")}>Lost</option> </select> </form> </div> <a${addAttribute(`/workspace/rfqs/${r.id}`, "href")} class="block mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-text-muted"> ${r.customer_name && renderTemplate`<span>${r.customer_name}</span>`} ${r.created_at && renderTemplate`<span>Created ${new Date(r.created_at).toLocaleDateString()}</span>`} ${r.due_date && renderTemplate`<span${addAttribute([r.due_date < today && !["won", "lost"].includes(r.status) ? "text-danger" : ""], "class:list")}>
Due ${(/* @__PURE__ */ new Date(r.due_date + "T00:00:00Z")).toLocaleDateString()} </span>`} ${r.priority && renderTemplate`<span${addAttribute(["capitalize", priorityColors[r.priority] || ""], "class:list")}>${r.priority}</span>`} ${r.estimated_value && renderTemplate`<span>${formatCurrency(Number(r.estimated_value), r.currency_code || "INR")}</span>`} </a> </div>`)} </div> <div class="hidden lg:block overflow-x-auto"> <table class="w-full text-sm"> <thead> <tr class="border-b border-border text-left"> <th class="pb-3 font-medium text-text-muted text-xs">RFQ #</th> <th class="pb-3 font-medium text-text-muted text-xs">Part</th> <th class="pb-3 font-medium text-text-muted text-xs">Customer</th> <th class="pb-3 font-medium text-text-muted text-xs">RFQ Date</th> <th class="pb-3 font-medium text-text-muted text-xs">Due Date</th> <th class="pb-3 font-medium text-text-muted text-xs">Status</th> <th class="pb-3 font-medium text-text-muted text-xs">Priority</th> <th class="pb-3 font-medium text-text-muted text-xs">Value</th> </tr> </thead> <tbody class="divide-y divide-border"> ${rfqs.results.map((r) => renderTemplate`<tr class="hover:bg-surface-card/50 transition-colors"> <td class="py-3 pr-4"><a${addAttribute(`/workspace/rfqs/${r.id}`, "href")} class="font-medium text-primary hover:underline">${r.rfq_number}</a></td> <td class="py-3 pr-4 truncate max-w-[150px]">${r.part_name || "\u2014"}</td> <td class="py-3 pr-4 text-text-muted truncate max-w-[120px]">${r.customer_name || "\u2014"}</td> <td class="py-3 pr-4 text-text-muted">${r.created_at ? new Date(r.created_at).toLocaleDateString() : "\u2014"}</td> <td class="py-3 pr-4 text-text-muted"> ${r.due_date ? renderTemplate`<span${addAttribute([r.due_date < today && !["won", "lost"].includes(r.status) ? "text-danger" : ""], "class:list")}> ${(/* @__PURE__ */ new Date(r.due_date + "T00:00:00Z")).toLocaleDateString()} </span>` : "\u2014"} </td> <td class="py-3 pr-4"> <form method="POST" class="inline"> <input type="hidden" name="rfq_id"${addAttribute(r.id, "value")}> <select name="new_status" onchange="this.form.submit()"${addAttribute(["text-xs font-medium rounded-md px-2 py-1 pr-5 cursor-pointer appearance-none transition-all hover:ring-2 hover:ring-primary/40 focus:outline-none focus:ring-2 focus:ring-primary", r.status === "new" ? "bg-blue-500/15 text-blue-400 border border-blue-500/30" : r.status === "reviewing" ? "bg-purple-500/15 text-purple-400 border border-purple-500/30" : r.status === "costing" ? "bg-amber-500/15 text-amber-400 border border-amber-500/30" : r.status === "quote_ready" ? "bg-cyan-500/15 text-cyan-400 border border-cyan-500/30" : r.status === "quote_sent" ? "bg-indigo-500/15 text-indigo-400 border border-indigo-500/30" : r.status === "won" ? "bg-green-500/15 text-green-400 border border-green-500/30" : r.status === "lost" ? "bg-red-500/15 text-red-400 border border-red-500/30" : "bg-gray-500/15 text-gray-400 border border-gray-500/30"], "class:list")} style="background-image:url('data:image/svg+xml,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%2210%22 height=%2210%22 viewBox=%220 0 24 24%22 fill=%22none%22 stroke=%22%239ca3af%22 stroke-width=%222%22><path d=%22M6 9l6 6 6-6%22/></svg>');background-repeat:no-repeat;background-position:right 4px center;"> <option value="new"${addAttribute(r.status === "new", "selected")}>New</option> <option value="reviewing"${addAttribute(r.status === "reviewing", "selected")}>Reviewing</option> <option value="costing"${addAttribute(r.status === "costing", "selected")}>Costing</option> <option value="quote_ready"${addAttribute(r.status === "quote_ready", "selected")}>Quote Ready</option> <option value="quote_sent"${addAttribute(r.status === "quote_sent", "selected")}>Quote Sent</option> <option value="won"${addAttribute(r.status === "won", "selected")}>Won</option> <option value="lost"${addAttribute(r.status === "lost", "selected")}>Lost</option> </select> </form> </td> <td class="py-3 pr-4"><span${addAttribute(["text-xs capitalize", priorityColors[r.priority] || ""], "class:list")}>${r.priority || "\u2014"}</span></td> <td class="py-3 text-text-muted">${r.estimated_value ? formatCurrency(Number(r.estimated_value), r.currency_code || "INR") : "\u2014"}</td> </tr>`)} </tbody> </table> </div> ` })}`}  ${totalPages > 0 && renderTemplate`<div class="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2"> <div class="flex items-center gap-2 text-xs text-text-muted"> <span>Showing ${showFrom}–${showTo} of ${totalRfqs} RFQs</span> <select id="per-page-select" class="ml-2 px-2 py-1 bg-surface border border-border rounded text-xs focus:outline-none focus:border-primary"> ${[10, 25, 50, 100].map((n) => renderTemplate`<option${addAttribute(n, "value")}${addAttribute(perPage === n, "selected")}>${n} per page</option>`)} </select> </div> ${totalPages > 1 && renderTemplate`<nav class="flex items-center gap-1" aria-label="Pagination"> <a${addAttribute(currentPage > 1 ? paginationUrl(currentPage - 1) : void 0, "href")}${addAttribute(["px-2.5 py-1.5 text-xs rounded border transition-colors", currentPage <= 1 ? "border-border text-text-muted/40 pointer-events-none" : "border-border text-text-muted hover:bg-surface-card hover:text-text"], "class:list")}${addAttribute(currentPage <= 1, "aria-disabled")}>Previous</a> ${pageNumbers.map((p) => p === "..." ? renderTemplate`<span class="px-2 py-1.5 text-xs text-text-muted">…</span>` : renderTemplate`<a${addAttribute(paginationUrl(p), "href")}${addAttribute(["px-2.5 py-1.5 text-xs rounded border transition-colors", p === currentPage ? "border-primary bg-primary text-white" : "border-border text-text-muted hover:bg-surface-card hover:text-text"], "class:list")}${addAttribute(p === currentPage ? "page" : void 0, "aria-current")}>${p}</a>`)} <a${addAttribute(currentPage < totalPages ? paginationUrl(currentPage + 1) : void 0, "href")}${addAttribute(["px-2.5 py-1.5 text-xs rounded border transition-colors", currentPage >= totalPages ? "border-border text-text-muted/40 pointer-events-none" : "border-border text-text-muted hover:bg-surface-card hover:text-text"], "class:list")}${addAttribute(currentPage >= totalPages, "aria-disabled")}>Next</a> </nav>`} </div>`} </div> ` })} ${renderScript($$result, "C:/Sheet Metal Calculator/src/pages/workspace/rfqs/index.astro?astro&type=script&index=0&lang.ts")}`;
}, "C:/Sheet Metal Calculator/src/pages/workspace/rfqs/index.astro", void 0);

const $$file = "C:/Sheet Metal Calculator/src/pages/workspace/rfqs/index.astro";
const $$url = "/workspace/rfqs/";

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  default: $$Index,
  file: $$file,
  prerender,
  url: $$url
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
