globalThis.process ??= {}; globalThis.process.env ??= {};
import { c as createAstro, a as createComponent, f as renderComponent, r as renderTemplate, b as addAttribute, m as maybeRenderHead } from '../../../chunks/astro/server_CKlUuTrP.mjs';
import { $ as $$WorkspaceLayout } from '../../../chunks/WorkspaceLayout_D4AJDwuY.mjs';
import { t as todayIST } from '../../../chunks/rfq-filters_C3sM_JAF.mjs';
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
  const db = Astro2.locals.runtime.env.DB;
  if (Astro2.request.method === "POST") {
    const form = await Astro2.request.formData();
    const rfqId = form.get("rfq_id")?.toString();
    const newStatus = form.get("status")?.toString();
    if (rfqId && newStatus) {
      await db.prepare("UPDATE rfqs SET status = ?, updated_at = datetime('now') WHERE id = ? AND user_id = ?").bind(newStatus, rfqId, user.id).run();
      return new Response(JSON.stringify({ success: true }), { headers: { "Content-Type": "application/json" } });
    }
  }
  const rfqs = await db.prepare("SELECT r.*, c.company_name FROM rfqs r LEFT JOIN customers c ON r.customer_id = c.id WHERE r.user_id = ? AND r.status NOT IN ('expired') ORDER BY r.updated_at DESC").bind(user.id).all();
  const columns = [
    { id: "new", label: "New", color: "blue" },
    { id: "reviewing", label: "Reviewing", color: "purple" },
    { id: "costing", label: "Costing", color: "amber" },
    { id: "quote_ready", label: "Quote Ready", color: "cyan" },
    { id: "quote_sent", label: "Quote Sent", color: "indigo" },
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
  const today = todayIST();
  const priorityDots = {
    low: "bg-text-muted",
    medium: "bg-warning",
    high: "bg-orange-400",
    critical: "bg-danger"
  };
  return renderTemplate`${renderComponent($$result, "WorkspaceLayout", $$WorkspaceLayout, { "title": "RFQ Pipeline", "user": user }, { "default": async ($$result2) => renderTemplate(_a || (_a = __template([" ", '<div class="space-y-6"> <div class="flex items-center justify-between"> <div> <h1 class="heading-1-workspace">RFQ Pipeline</h1> <p class="text-text-muted text-sm mt-1">Drag RFQs between columns to update status</p> </div> <a href="/workspace/rfqs" class="inline-flex items-center gap-2 px-4 py-2.5 border border-border rounded-lg text-sm hover:bg-surface-card transition-colors"> <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M4 6h16M4 10h16M4 14h16M4 18h16"></path></svg>\nList View\n</a> </div> <!-- Kanban Board --> <div class="overflow-x-auto pb-4 -mx-4 px-4 lg:mx-0 lg:px-0"> <div class="flex gap-4 min-w-max" id="kanban-board"> ', " </div> </div> </div> <script>\n    (function() {\n      let draggedCard = null;\n\n      document.querySelectorAll('.kanban-card').forEach(card => {\n        card.addEventListener('dragstart', (e) => {\n          draggedCard = e.target;\n          e.target.style.opacity = '0.5';\n          e.dataTransfer.effectAllowed = 'move';\n        });\n        card.addEventListener('dragend', (e) => {\n          e.target.style.opacity = '1';\n          draggedCard = null;\n          document.querySelectorAll('.kanban-column').forEach(col => col.classList.remove('ring-2', 'ring-primary/50'));\n        });\n      });\n\n      document.querySelectorAll('.kanban-column').forEach(column => {\n        column.addEventListener('dragover', (e) => {\n          e.preventDefault();\n          e.dataTransfer.dropEffect = 'move';\n          column.classList.add('ring-2', 'ring-primary/50');\n        });\n        column.addEventListener('dragleave', () => {\n          column.classList.remove('ring-2', 'ring-primary/50');\n        });\n        column.addEventListener('drop', async (e) => {\n          e.preventDefault();\n          column.classList.remove('ring-2', 'ring-primary/50');\n          if (!draggedCard) return;\n\n          const rfqId = draggedCard.dataset.rfqId;\n          const newStatus = column.dataset.status;\n          column.appendChild(draggedCard);\n\n          // Update count badges\n          document.querySelectorAll('[data-column]').forEach(col => {\n            const count = col.querySelector('.kanban-column').children.length;\n            col.querySelector('.text-text-muted').textContent = count;\n          });\n\n          // Send update to server\n          const formData = new FormData();\n          formData.append('rfq_id', rfqId);\n          formData.append('status', newStatus);\n          await fetch(window.location.pathname, { method: 'POST', body: formData });\n        });\n      });\n    })();\n  <\/script> "])), maybeRenderHead(), columns.map((col) => renderTemplate`<div class="w-64 shrink-0"${addAttribute(col.id, "data-column")}> <div class="flex items-center gap-2 mb-3 px-1"> <div${addAttribute(["w-2.5 h-2.5 rounded-full", `bg-${col.color}-500`], "class:list")}></div> <h3 class="card-title">${col.label}</h3> <span class="text-xs text-text-muted ml-auto">${rfqsByStatus[col.id].length}</span> </div> <div class="space-y-2 min-h-[200px] p-2 rounded-xl bg-surface-elevated/50 border border-border/50 kanban-column"${addAttribute(col.id, "data-status")}> ${rfqsByStatus[col.id].map((rfq) => renderTemplate`<div class="bg-surface-card border border-border rounded-lg p-3 cursor-grab active:cursor-grabbing hover:border-border-hover transition-colors kanban-card" draggable="true"${addAttribute(rfq.id, "data-rfq-id")}> <div class="flex items-center gap-2 mb-1.5"> <div${addAttribute(["w-1.5 h-1.5 rounded-full shrink-0", priorityDots[rfq.priority] || priorityDots.medium], "class:list")}></div> <a${addAttribute(`/workspace/rfqs/${rfq.id}`, "href")} class="text-xs font-medium text-primary hover:underline truncate">${rfq.rfq_number}</a> </div> ${rfq.part_name && renderTemplate`<p class="text-xs text-text truncate mb-1">${rfq.part_name}</p>`} <div class="flex items-center justify-between text-xs text-text-muted"> <span class="truncate">${rfq.company_name || "\u2014"}</span> ${rfq.estimated_value && renderTemplate`<span>${rfq.currency_code || "INR"} ${Number(rfq.estimated_value).toLocaleString()}</span>`} </div> ${rfq.due_date && renderTemplate`<p${addAttribute(["text-xs mt-1.5", rfq.due_date < today && !["won", "lost"].includes(rfq.status) ? "text-danger" : "text-text-muted"], "class:list")}>
Due: ${(/* @__PURE__ */ new Date(rfq.due_date + "T00:00:00Z")).toLocaleDateString()} </p>`} </div>`)} </div> </div>`)) })}`;
}, "C:/Sheet Metal Calculator/src/pages/workspace/rfqs/pipeline.astro", void 0);

const $$file = "C:/Sheet Metal Calculator/src/pages/workspace/rfqs/pipeline.astro";
const $$url = "/workspace/rfqs/pipeline";

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  default: $$Pipeline,
  file: $$file,
  prerender,
  url: $$url
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
