globalThis.process ??= {}; globalThis.process.env ??= {};
import { c as createAstro, a as createComponent, f as renderComponent, r as renderTemplate, b as addAttribute, m as maybeRenderHead } from '../../../chunks/astro/server_CKlUuTrP.mjs';
import { $ as $$WorkspaceLayout } from '../../../chunks/WorkspaceLayout_QAAiPSSZ.mjs';
import { t as todayIST } from '../../../chunks/rfq-filters_DR-3mxFu.mjs';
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
  return renderTemplate`${renderComponent($$result, "WorkspaceLayout", $$WorkspaceLayout, { "title": "RFQ Pipeline", "user": user, "data-astro-cid-ktb3mqf6": true }, { "default": async ($$result2) => renderTemplate(_a || (_a = __template([" ", '<div class="space-y-4" data-astro-cid-ktb3mqf6> <!-- Header --> <div class="flex items-center justify-between" data-astro-cid-ktb3mqf6> <div data-astro-cid-ktb3mqf6> <h1 class="heading-1-workspace" data-astro-cid-ktb3mqf6>RFQ Pipeline</h1> <p class="text-text-muted text-sm mt-1" data-astro-cid-ktb3mqf6>Drag RFQs between columns to update status</p> </div> <a href="/workspace/rfqs" class="inline-flex items-center gap-2 px-4 py-2.5 border border-border rounded-lg text-sm hover:bg-surface-card transition-colors" data-astro-cid-ktb3mqf6> <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" data-astro-cid-ktb3mqf6><path d="M4 6h16M4 10h16M4 14h16M4 18h16" data-astro-cid-ktb3mqf6></path></svg>\nList View\n</a> </div> <!-- Stage Navigation Chips --> <div class="flex gap-2 flex-wrap" id="nav-chips" data-astro-cid-ktb3mqf6> ', ' </div> <!-- Kanban Board --> <div class="overflow-x-auto pb-4" id="board-scroll" data-astro-cid-ktb3mqf6> <div class="flex gap-3 min-w-max" id="kanban-board" data-astro-cid-ktb3mqf6> ', ` </div> </div> </div>  <script>
    (function() {
      const board = document.getElementById('board-scroll');
      const colIds = ['new','reviewing','costing','quote_ready','quote_sent','won','lost'];
      const chips = document.querySelectorAll('#nav-chips .nav-chip');
      let currentIdx = 0;

      function scrollToCol(idx) {
        idx = Math.max(0, Math.min(colIds.length - 1, idx));
        currentIdx = idx;
        const col = document.querySelector('[data-column="' + colIds[idx] + '"]');
        if (col) board.scrollTo({ left: col.offsetLeft, behavior: 'smooth' });
        chips.forEach((c, i) => c.classList.toggle('active', i === currentIdx));
      }

      // Detect current column on scroll
      board.addEventListener('scroll', function() {
        for (let i = colIds.length - 1; i >= 0; i--) {
          const col = document.querySelector('[data-column="' + colIds[i] + '"]');
          if (col && col.offsetLeft <= board.scrollLeft + 50) { currentIdx = i; break; }
        }
        chips.forEach((c, i) => c.classList.toggle('active', i === currentIdx));
      });

      // Chips = direct jump
      chips.forEach(function(btn, i) {
        btn.addEventListener('click', function() { scrollToCol(i); });
      });

      // Shift+Wheel = column jump
      board.addEventListener('wheel', function(e) {
        if (e.shiftKey) {
          e.preventDefault();
          scrollToCol(currentIdx + (e.deltaY > 0 ? 1 : -1));
        }
      }, { passive: false });

      // Initialize
      chips[0].classList.add('active');

      // Drag & drop
      let draggedCard = null;
      document.querySelectorAll('.kanban-card').forEach(function(card) {
        card.addEventListener('dragstart', function(e) {
          draggedCard = e.target;
          e.target.style.opacity = '0.5';
          e.dataTransfer.effectAllowed = 'move';
        });
        card.addEventListener('dragend', function(e) {
          e.target.style.opacity = '1';
          draggedCard = null;
          document.querySelectorAll('.kanban-column').forEach(function(col) { col.classList.remove('ring-2', 'ring-primary/50'); });
        });
      });
      document.querySelectorAll('.kanban-column').forEach(function(column) {
        column.addEventListener('dragover', function(e) {
          e.preventDefault();
          column.classList.add('ring-2', 'ring-primary/50');
        });
        column.addEventListener('dragleave', function() {
          column.classList.remove('ring-2', 'ring-primary/50');
        });
        column.addEventListener('drop', async function(e) {
          e.preventDefault();
          column.classList.remove('ring-2', 'ring-primary/50');
          if (!draggedCard) return;
          column.appendChild(draggedCard);
          document.querySelectorAll('[data-column]').forEach(function(col) {
            col.querySelector('.text-text-muted').textContent = col.querySelector('.kanban-column').children.length;
          });
          const fd = new FormData();
          fd.append('rfq_id', draggedCard.dataset.rfqId);
          fd.append('status', column.dataset.status);
          await fetch(window.location.pathname, { method: 'POST', body: fd });
        });
      });
    })();
  <\/script> `])), maybeRenderHead(), columns.map((col) => renderTemplate`<button${addAttribute(col.id, "data-target")} class="nav-chip px-3 py-1.5 text-xs font-medium rounded-full border border-border hover:border-primary hover:text-primary transition-colors" data-astro-cid-ktb3mqf6>${col.label}</button>`), columns.map((col) => renderTemplate`<div class="w-[190px] shrink-0"${addAttribute(col.id, "data-column")} data-astro-cid-ktb3mqf6> <div class="flex items-center gap-2 mb-3 px-1" data-astro-cid-ktb3mqf6> <div${addAttribute(["w-2.5 h-2.5 rounded-full", `bg-${col.color}-500`], "class:list")} data-astro-cid-ktb3mqf6></div> <h3 class="card-title text-xs" data-astro-cid-ktb3mqf6>${col.label}</h3> <span class="text-xs text-text-muted ml-auto" data-astro-cid-ktb3mqf6>${rfqsByStatus[col.id].length}</span> </div> <div class="space-y-2 min-h-[200px] p-2 rounded-xl bg-surface-elevated/50 border border-border/50 kanban-column"${addAttribute(col.id, "data-status")} data-astro-cid-ktb3mqf6> ${rfqsByStatus[col.id].map((rfq) => renderTemplate`<div class="bg-surface-card border border-border rounded-lg p-2.5 cursor-grab active:cursor-grabbing hover:border-border-hover transition-colors kanban-card" draggable="true"${addAttribute(rfq.id, "data-rfq-id")} data-astro-cid-ktb3mqf6> <div class="flex items-center gap-1.5 mb-1" data-astro-cid-ktb3mqf6> <div${addAttribute(["w-1.5 h-1.5 rounded-full shrink-0", priorityDots[rfq.priority] || priorityDots.medium], "class:list")} data-astro-cid-ktb3mqf6></div> <a${addAttribute(`/workspace/rfqs/${rfq.id}`, "href")} class="text-xs font-medium text-primary hover:underline truncate" data-astro-cid-ktb3mqf6>${rfq.rfq_number}</a> </div> ${rfq.part_name && renderTemplate`<p class="text-[11px] text-text truncate mb-0.5" data-astro-cid-ktb3mqf6>${rfq.part_name}</p>`} <div class="flex items-center justify-between text-[11px] text-text-muted" data-astro-cid-ktb3mqf6> <span class="truncate" data-astro-cid-ktb3mqf6>${rfq.company_name || "\u2014"}</span> ${rfq.estimated_value && renderTemplate`<span class="shrink-0" data-astro-cid-ktb3mqf6>${rfq.currency_code || "INR"} ${Number(rfq.estimated_value).toLocaleString()}</span>`} </div> ${rfq.due_date && renderTemplate`<p${addAttribute(["text-[11px] mt-1", rfq.due_date < today && !["won", "lost"].includes(rfq.status) ? "text-danger" : "text-text-muted"], "class:list")} data-astro-cid-ktb3mqf6>
Due: ${(/* @__PURE__ */ new Date(rfq.due_date + "T00:00:00Z")).toLocaleDateString()} </p>`} </div>`)} </div> </div>`)) })}`;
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
