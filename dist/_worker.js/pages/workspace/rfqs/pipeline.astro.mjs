globalThis.process ??= {}; globalThis.process.env ??= {};
import { c as createAstro, a as createComponent, f as renderComponent, r as renderTemplate, b as addAttribute, m as maybeRenderHead } from '../../../chunks/astro/server_mi8S-P_H.mjs';
import { $ as $$WorkspaceLayout } from '../../../chunks/WorkspaceLayout_Bf7zAoo6.mjs';
import { t as todayIST } from '../../../chunks/rfq-filters_CDccfxI4.mjs';
import { a as formatCompactCurrency } from '../../../chunks/currency_vK3dncls.mjs';
/* empty css                                          */
export { renderers } from '../../../renderers.mjs';

var __freeze = Object.freeze;
var __defProp = Object.defineProperty;
var __template = (cooked, raw) => __freeze(__defProp(cooked, "raw", { value: __freeze(cooked.slice()) }));
var _a;
const $$Astro = createAstro("https://mfgcal.com");
const prerender = false;
const $$Pipeline = createComponent(async ($$result, $$props, $$slots) => {
  const Astro2 = $$result.createAstro($$Astro, $$props, $$slots);
  Astro2.self = $$Pipeline;
  const user = Astro2.locals.user;
  const can = Astro2.locals.can;
  if (!can("rfqs", "view")) return Astro2.redirect("/workspace/403");
  const db = Astro2.locals.runtime.env.DB;
  const rfqs = await db.prepare("SELECT r.*, c.company_name FROM rfqs r LEFT JOIN customers c ON r.customer_id = c.id WHERE r.company_id = ? ORDER BY r.updated_at DESC").bind(user.company_id).all();
  const columns = [
    { id: "new", label: "Business Development", color: "blue" },
    { id: "reviewing", label: "Product Development", color: "indigo" },
    { id: "parallel_review", label: "Parallel Department Review", color: "purple" },
    { id: "consolidation", label: "PD Consolidation", color: "violet" },
    { id: "costing", label: "Customer Pricing", color: "amber" },
    { id: "management_review", label: "Management Review", color: "orange" },
    { id: "quote_ready", label: "Quote Ready", color: "cyan" },
    { id: "quote_sent", label: "Quote Submitted", color: "teal" },
    { id: "won", label: "Won", color: "green" },
    { id: "lost", label: "Lost", color: "red" }
  ];
  const rfqsByStatus = {};
  columns.forEach((col) => {
    rfqsByStatus[col.id] = [];
  });
  rfqs.results.forEach((r) => {
    if (rfqsByStatus[r.status]) rfqsByStatus[r.status].push(r);
  });
  let deptProgressByRfq = {};
  try {
    const reviewRfqs = (rfqsByStatus["parallel_review"] || []).map((r) => r.id);
    if (reviewRfqs.length > 0) {
      const tasks = await db.prepare(
        `SELECT rfq_id, status FROM rfq_department_tasks WHERE rfq_id IN (${reviewRfqs.map(() => "?").join(",")}) AND company_id = ?`
      ).bind(...reviewRfqs, user.company_id).all();
      for (const t of tasks.results || []) {
        if (!deptProgressByRfq[t.rfq_id]) deptProgressByRfq[t.rfq_id] = { completed: 0, total: 0 };
        deptProgressByRfq[t.rfq_id].total++;
        if (t.status === "completed") deptProgressByRfq[t.rfq_id].completed++;
      }
    }
  } catch {
  }
  const today = todayIST();
  const priorityDots = { low: "bg-text-muted", medium: "bg-warning", high: "bg-orange-400", critical: "bg-danger" };
  return renderTemplate`${renderComponent($$result, "WorkspaceLayout", $$WorkspaceLayout, { "title": "RFQ Pipeline", "user": user, "data-astro-cid-ktb3mqf6": true }, { "default": async ($$result2) => renderTemplate(_a || (_a = __template([" ", '<div class="space-y-4" data-astro-cid-ktb3mqf6> <div class="flex items-center justify-between" data-astro-cid-ktb3mqf6> <div data-astro-cid-ktb3mqf6> <h1 class="heading-1-workspace" data-astro-cid-ktb3mqf6>RFQ Pipeline</h1> <p class="text-text-muted text-sm mt-1" data-astro-cid-ktb3mqf6>Workflow status monitor \u2014 stages advance automatically through workflow actions</p> </div> <a href="/workspace/rfqs" class="inline-flex items-center gap-2 px-4 py-2.5 border border-border rounded-lg text-sm hover:bg-surface-card transition-colors" data-astro-cid-ktb3mqf6> <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" data-astro-cid-ktb3mqf6><path d="M4 6h16M4 10h16M4 14h16M4 18h16" data-astro-cid-ktb3mqf6></path></svg>\nList View\n</a> </div> <div class="flex gap-2 flex-wrap" id="nav-chips" data-astro-cid-ktb3mqf6> ', ' </div> <div class="overflow-x-auto pb-4" id="board-scroll" data-astro-cid-ktb3mqf6> <div class="flex gap-3 min-w-max" data-astro-cid-ktb3mqf6> ', " </div> </div> </div>  <script>\n    (function() {\n      const board = document.getElementById('board-scroll');\n      const chips = document.querySelectorAll('#nav-chips .nav-chip');\n      let currentIdx = 0;\n      function scrollToCol(idx) { const cols = document.querySelectorAll('[data-column]'); idx = Math.max(0, Math.min(cols.length-1, idx)); currentIdx = idx; cols[idx]?.scrollIntoView({behavior:'smooth', inline:'start', block:'nearest'}); chips.forEach((c,i) => c.classList.toggle('active', i===idx)); }\n      chips.forEach((btn,i) => btn.addEventListener('click', () => scrollToCol(i)));\n      if (chips[0]) chips[0].classList.add('active');\n    })();\n  <\/script> "])), maybeRenderHead(), columns.map((col) => renderTemplate`<button${addAttribute(col.id, "data-target")} class="nav-chip px-3 py-1.5 text-xs font-medium rounded-full border border-border hover:border-primary hover:text-primary transition-colors" data-astro-cid-ktb3mqf6>${col.label} <span class="text-text-muted ml-1" data-astro-cid-ktb3mqf6>${rfqsByStatus[col.id].length}</span></button>`), columns.map((col) => renderTemplate`<div class="w-[200px] shrink-0"${addAttribute(col.id, "data-column")} data-astro-cid-ktb3mqf6> <div class="flex items-center gap-2 mb-3 px-1" data-astro-cid-ktb3mqf6> <div${addAttribute(["w-2.5 h-2.5 rounded-full", `bg-${col.color}-500`], "class:list")} data-astro-cid-ktb3mqf6></div> <h3 class="text-xs font-semibold" data-astro-cid-ktb3mqf6>${col.label}</h3> <span class="text-xs text-text-muted ml-auto" data-astro-cid-ktb3mqf6>${rfqsByStatus[col.id].length}</span> </div> <div class="space-y-2 min-h-[200px] p-2 rounded-xl border border-border/50 bg-surface-elevated/50" data-astro-cid-ktb3mqf6> ${rfqsByStatus[col.id].map((rfq) => {
    const progress = deptProgressByRfq[rfq.id];
    const daysLeft = rfq.due_date ? Math.round(((/* @__PURE__ */ new Date(rfq.due_date + "T00:00:00Z")).getTime() - (/* @__PURE__ */ new Date(today + "T00:00:00Z")).getTime()) / 864e5) : null;
    return renderTemplate`<a${addAttribute(`/workspace/rfqs/${rfq.id}`, "href")} class="block bg-surface-card border border-border rounded-lg p-2.5 hover:border-primary/50 transition-colors" data-astro-cid-ktb3mqf6> <div class="flex items-center gap-1.5 mb-1" data-astro-cid-ktb3mqf6> <div${addAttribute(["w-1.5 h-1.5 rounded-full shrink-0", priorityDots[rfq.priority] || priorityDots.medium], "class:list")} data-astro-cid-ktb3mqf6></div> <span class="text-xs font-medium text-primary truncate" data-astro-cid-ktb3mqf6>${rfq.rfq_number}</span> </div> ${rfq.part_name && renderTemplate`<p class="text-[11px] text-text truncate" data-astro-cid-ktb3mqf6>${rfq.part_name}</p>`} <p class="text-[11px] text-text-muted truncate" data-astro-cid-ktb3mqf6>${rfq.company_name || "\u2014"}</p> <div class="flex items-center justify-between mt-1.5 text-[10px]" data-astro-cid-ktb3mqf6> ${rfq.due_date ? renderTemplate`<span${addAttribute(["font-medium", daysLeft !== null && daysLeft < 0 ? "text-danger" : daysLeft !== null && daysLeft < 3 ? "text-warning" : "text-text-muted"], "class:list")} data-astro-cid-ktb3mqf6> ${(/* @__PURE__ */ new Date(rfq.due_date + "T00:00:00Z")).toLocaleDateString("en-IN", { day: "2-digit", month: "short" })} ${daysLeft !== null && (daysLeft < 0 ? " \u{1F534}" : daysLeft < 3 ? " \u{1F7E1}" : "")} </span>` : renderTemplate`<span data-astro-cid-ktb3mqf6></span>`} ${rfq.estimated_value && renderTemplate`<span class="text-text-muted"${addAttribute(formatCompactCurrency(Number(rfq.estimated_value), rfq.currency_code || "INR").full, "title")} data-astro-cid-ktb3mqf6>${formatCompactCurrency(Number(rfq.estimated_value), rfq.currency_code || "INR").compact}</span>`} </div> ${progress && progress.total > 0 && renderTemplate`<div class="mt-1.5" data-astro-cid-ktb3mqf6> <div class="text-[10px] text-text-muted mb-0.5" data-astro-cid-ktb3mqf6>${progress.completed}/${progress.total} Depts</div> <div class="w-full h-1 bg-surface rounded-full" data-astro-cid-ktb3mqf6><div class="h-full bg-primary rounded-full"${addAttribute(`width:${Math.round(progress.completed / progress.total * 100)}%`, "style")} data-astro-cid-ktb3mqf6></div></div> </div>`} </a>`;
  })} </div> </div>`)) })}`;
}, "C:/Sheet Metal Calculator/src/pages/workspace/rfqs/pipeline.astro", void 0);

const $$file = "C:/Sheet Metal Calculator/src/pages/workspace/rfqs/pipeline.astro";
const $$url = "/workspace/rfqs/pipeline/";

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  default: $$Pipeline,
  file: $$file,
  prerender,
  url: $$url
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
