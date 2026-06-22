globalThis.process ??= {}; globalThis.process.env ??= {};
import { c as createAstro, a as createComponent, d as renderComponent, r as renderTemplate, b as addAttribute, m as maybeRenderHead } from '../../../chunks/astro/server_BaikB3hC.mjs';
import { $ as $$WorkspaceLayout } from '../../../chunks/WorkspaceLayout_BOv69cEc.mjs';
import { t as todayIST } from '../../../chunks/rfq-filters_f7-Ug8KD.mjs';
import { f as formatCurrency } from '../../../chunks/currency_Bu2grnLS.mjs';
import { isTerminal, canTransition, BACKWARD_MSG } from '../../../chunks/rfq-pipeline_3QP5oX7Z.mjs';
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
  if (Astro2.request.method === "POST") {
    const form = await Astro2.request.formData();
    const action = form.get("action")?.toString();
    if (action === "reopen") {
      const rfqId2 = form.get("rfq_id")?.toString();
      const newStatus2 = form.get("status")?.toString();
      const reason = form.get("reason")?.toString();
      if (!rfqId2 || !newStatus2 || !reason) {
        return new Response(JSON.stringify({ error: "Missing fields" }), { status: 400, headers: { "Content-Type": "application/json" } });
      }
      const rfq2 = await db.prepare("SELECT status FROM rfqs WHERE id = ? AND user_id = ?").bind(rfqId2, user.id).first();
      if (!rfq2 || !isTerminal(rfq2.status)) {
        return new Response(JSON.stringify({ error: "RFQ not in terminal state" }), { status: 400, headers: { "Content-Type": "application/json" } });
      }
      const logId = crypto.randomUUID();
      await db.batch([
        db.prepare("INSERT INTO rfq_status_log (id, rfq_id, user_id, old_status, new_status, reason) VALUES (?,?,?,?,?,?)").bind(logId, rfqId2, user.id, rfq2.status, newStatus2, reason),
        db.prepare("UPDATE rfqs SET status = ?, updated_at = datetime('now') WHERE id = ? AND user_id = ?").bind(newStatus2, rfqId2, user.id)
      ]);
      return new Response(JSON.stringify({ success: true }), { headers: { "Content-Type": "application/json" } });
    }
    const rfqId = form.get("rfq_id")?.toString();
    const newStatus = form.get("status")?.toString();
    if (!rfqId || !newStatus) {
      return new Response(JSON.stringify({ error: "Missing fields" }), { status: 400, headers: { "Content-Type": "application/json" } });
    }
    const rfq = await db.prepare("SELECT status FROM rfqs WHERE id = ? AND user_id = ?").bind(rfqId, user.id).first();
    if (!rfq) {
      return new Response(JSON.stringify({ error: "RFQ not found" }), { status: 404, headers: { "Content-Type": "application/json" } });
    }
    if (!canTransition(rfq.status, newStatus)) {
      return new Response(JSON.stringify({ error: BACKWARD_MSG }), { status: 403, headers: { "Content-Type": "application/json" } });
    }
    if (rfq.status === "costing" && newStatus === "quote_ready") {
      const existing = await db.prepare("SELECT COUNT(*) as c FROM rfq_review_categories WHERE rfq_id = ?").bind(rfqId).first();
      if (!existing || existing.c === 0) {
        const { REVIEW_CATEGORIES: RC, getSubActivities, MANDATORY_FOR_QUOTE_READY: MFQ } = await import('../../../chunks/costing-workflow_D5RpOwL_.mjs');
        const rfqData = await db.prepare("SELECT manufacturing_process FROM rfqs WHERE id = ?").bind(rfqId).first();
        const subActs = getSubActivities(rfqData?.manufacturing_process);
        for (const c of RC) {
          const catId = crypto.randomUUID();
          await db.prepare("INSERT INTO rfq_review_categories (id, rfq_id, category_key, status, is_required, sort_order) VALUES (?, ?, ?, 'not_started', ?, ?)").bind(catId, rfqId, c.key, MFQ.includes(c.key) ? 1 : 0, c.sort).run();
          for (let i = 0; i < (subActs[c.key] || []).length; i++) {
            await db.prepare("INSERT INTO rfq_review_activities (id, review_category_id, name, status, sort_order) VALUES (?, ?, ?, 'not_started', ?)").bind(crypto.randomUUID(), catId, subActs[c.key][i], i).run();
          }
        }
      }
      return new Response(JSON.stringify({ redirect: `/workspace/rfqs/${rfqId}?costing_blocked=1#costing-dashboard` }), { status: 422, headers: { "Content-Type": "application/json" } });
    }
    if (rfq.status === "quote_ready" && newStatus === "quote_sent") {
      return new Response(JSON.stringify({ redirect: `/workspace/rfqs/${rfqId}?fill_commercial=1#commercial-quotation` }), { status: 422, headers: { "Content-Type": "application/json" } });
    }
    await db.prepare("UPDATE rfqs SET status = ?, updated_at = datetime('now') WHERE id = ? AND user_id = ?").bind(newStatus, rfqId, user.id).run();
    return new Response(JSON.stringify({ success: true }), { headers: { "Content-Type": "application/json" } });
  }
  const rfqs = await db.prepare("SELECT r.*, c.company_name FROM rfqs r LEFT JOIN customers c ON r.customer_id = c.id WHERE r.user_id = ? ORDER BY r.updated_at DESC").bind(user.id).all();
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
  return renderTemplate`${renderComponent($$result, "WorkspaceLayout", $$WorkspaceLayout, { "title": "RFQ Pipeline", "user": user, "data-astro-cid-ktb3mqf6": true }, { "default": async ($$result2) => renderTemplate(_a || (_a = __template([" ", '<div class="space-y-4" data-astro-cid-ktb3mqf6> <!-- Header --> <div class="flex items-center justify-between" data-astro-cid-ktb3mqf6> <div data-astro-cid-ktb3mqf6> <h1 class="heading-1-workspace" data-astro-cid-ktb3mqf6>RFQ Pipeline</h1> <p class="text-text-muted text-sm mt-1" data-astro-cid-ktb3mqf6>Drag RFQs between columns to update status</p> </div> <a href="/workspace/rfqs" class="inline-flex items-center gap-2 px-4 py-2.5 border border-border rounded-lg text-sm hover:bg-surface-card transition-colors" data-astro-cid-ktb3mqf6> <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" data-astro-cid-ktb3mqf6><path d="M4 6h16M4 10h16M4 14h16M4 18h16" data-astro-cid-ktb3mqf6></path></svg>\nList View\n</a> </div> <!-- Stage Navigation Chips --> <div class="flex gap-2 flex-wrap" id="nav-chips" data-astro-cid-ktb3mqf6> ', ' </div> <!-- Toast for error messages --> <div id="pipeline-toast" class="fixed top-4 right-4 z-50 hidden max-w-sm" data-astro-cid-ktb3mqf6> <div class="bg-danger/90 text-white px-4 py-3 rounded-lg shadow-lg text-sm flex items-center gap-2" data-astro-cid-ktb3mqf6> <svg class="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" data-astro-cid-ktb3mqf6><path stroke-linecap="round" stroke-linejoin="round" d="M12 9v2m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" data-astro-cid-ktb3mqf6></path></svg> <span id="toast-msg" data-astro-cid-ktb3mqf6></span> </div> </div> <!-- Reopen Modal --> <div id="reopen-modal" class="fixed inset-0 z-50 hidden items-center justify-center bg-black/50" data-astro-cid-ktb3mqf6> <div class="bg-surface-card border border-border rounded-xl p-6 w-full max-w-md mx-4 shadow-xl" data-astro-cid-ktb3mqf6> <h3 class="text-lg font-semibold mb-2" data-astro-cid-ktb3mqf6>Reopen RFQ</h3> <p class="text-sm text-text-muted mb-4" data-astro-cid-ktb3mqf6>This RFQ is in a terminal state. Provide a reason to reopen it.</p> <input type="hidden" id="reopen-rfq-id" data-astro-cid-ktb3mqf6> <label class="block text-sm font-medium mb-1" data-astro-cid-ktb3mqf6>Reopen to stage</label> <select id="reopen-stage" class="w-full rounded-lg border border-border bg-surface-elevated px-3 py-2 text-sm mb-3" data-astro-cid-ktb3mqf6> <option value="new" data-astro-cid-ktb3mqf6>New</option> <option value="reviewing" data-astro-cid-ktb3mqf6>Reviewing</option> <option value="costing" data-astro-cid-ktb3mqf6>Costing</option> <option value="quote_ready" data-astro-cid-ktb3mqf6>Quote Ready</option> <option value="quote_sent" data-astro-cid-ktb3mqf6>Quote Sent</option> </select> <label class="block text-sm font-medium mb-1" data-astro-cid-ktb3mqf6>Reason <span class="text-danger" data-astro-cid-ktb3mqf6>*</span></label> <textarea id="reopen-reason" rows="3" class="w-full rounded-lg border border-border bg-surface-elevated px-3 py-2 text-sm" placeholder="Why is this RFQ being reopened?" data-astro-cid-ktb3mqf6></textarea> <div class="flex justify-end gap-2 mt-4" data-astro-cid-ktb3mqf6> <button id="reopen-cancel" class="px-4 py-2 text-sm rounded-lg border border-border hover:bg-surface-elevated transition-colors" data-astro-cid-ktb3mqf6>Cancel</button> <button id="reopen-confirm" class="px-4 py-2 text-sm rounded-lg bg-primary text-white hover:bg-primary/90 transition-colors" data-astro-cid-ktb3mqf6>Reopen</button> </div> </div> </div> <!-- Kanban Board --> <div class="overflow-x-auto pb-4" id="board-scroll" data-astro-cid-ktb3mqf6> <div class="flex gap-3 min-w-max" id="kanban-board" data-astro-cid-ktb3mqf6> ', ` </div> </div> </div>  <script>
    (function() {
      const board = document.getElementById('board-scroll');
      const colIds = ['new','reviewing','costing','quote_ready','quote_sent','won','lost'];
      const chips = document.querySelectorAll('#nav-chips .nav-chip');
      let currentIdx = 0;

      // Valid forward transitions
      const VALID = { new:['reviewing'], reviewing:['costing'], costing:['quote_ready'], quote_ready:['quote_sent'], quote_sent:['won','lost'], won:[], lost:[] };
      const TERMINAL = ['won','lost'];
      const BACKWARD_MSG = "RFQs can only move forward in the pipeline. Use Reopen RFQ if a previous stage is required.";

      function showToast(msg) {
        const t = document.getElementById('pipeline-toast');
        document.getElementById('toast-msg').textContent = msg;
        t.classList.remove('hidden');
        setTimeout(() => t.classList.add('hidden'), 4000);
      }

      function scrollToCol(idx) {
        idx = Math.max(0, Math.min(colIds.length - 1, idx));
        currentIdx = idx;
        const col = document.querySelector('[data-column="' + colIds[idx] + '"]');
        if (col) board.scrollTo({ left: col.offsetLeft, behavior: 'smooth' });
        chips.forEach((c, i) => c.classList.toggle('active', i === currentIdx));
      }

      board.addEventListener('scroll', function() {
        for (let i = colIds.length - 1; i >= 0; i--) {
          const col = document.querySelector('[data-column="' + colIds[i] + '"]');
          if (col && col.offsetLeft <= board.scrollLeft + 50) { currentIdx = i; break; }
        }
        chips.forEach((c, i) => c.classList.toggle('active', i === currentIdx));
      });

      chips.forEach(function(btn, i) { btn.addEventListener('click', function() { scrollToCol(i); }); });

      board.addEventListener('wheel', function(e) {
        if (e.shiftKey) { e.preventDefault(); scrollToCol(currentIdx + (e.deltaY > 0 ? 1 : -1)); }
      }, { passive: false });

      chips[0].classList.add('active');

      // Drag & drop with validation
      let draggedCard = null;
      let draggedFrom = null;

      document.querySelectorAll('.kanban-card[draggable="true"]').forEach(function(card) {
        card.addEventListener('dragstart', function(e) {
          draggedCard = e.target;
          draggedFrom = e.target.dataset.rfqStatus;
          e.target.style.opacity = '0.5';
          e.dataTransfer.effectAllowed = 'move';
        });
        card.addEventListener('dragend', function(e) {
          e.target.style.opacity = '1';
          draggedCard = null;
          draggedFrom = null;
          document.querySelectorAll('.kanban-column').forEach(function(col) { col.classList.remove('drop-valid', 'drop-invalid'); });
        });
      });

      document.querySelectorAll('.kanban-column').forEach(function(column) {
        column.addEventListener('dragover', function(e) {
          e.preventDefault();
          if (!draggedFrom) return;
          const target = column.dataset.status;
          const valid = VALID[draggedFrom] && VALID[draggedFrom].includes(target);
          column.classList.remove('drop-valid', 'drop-invalid');
          column.classList.add(valid ? 'drop-valid' : 'drop-invalid');
          e.dataTransfer.dropEffect = valid ? 'move' : 'none';
        });
        column.addEventListener('dragleave', function() {
          column.classList.remove('drop-valid', 'drop-invalid');
        });
        column.addEventListener('drop', async function(e) {
          e.preventDefault();
          column.classList.remove('drop-valid', 'drop-invalid');
          if (!draggedCard || !draggedFrom) return;
          const target = column.dataset.status;
          const valid = VALID[draggedFrom] && VALID[draggedFrom].includes(target);
          if (!valid) { showToast(BACKWARD_MSG); return; }
          // Optimistic move
          column.appendChild(draggedCard);
          draggedCard.dataset.rfqStatus = target;
          // If moved to terminal, disable dragging and add lock
          if (TERMINAL.includes(target)) {
            draggedCard.setAttribute('draggable', 'false');
            draggedCard.classList.remove('cursor-grab', 'active:cursor-grabbing', 'hover:border-border-hover');
            draggedCard.classList.add('cursor-default', 'opacity-80');
          }
          // Update counts
          document.querySelectorAll('[data-column]').forEach(function(col) {
            const count = col.querySelector('.kanban-column').children.length;
            col.querySelector('.text-text-muted.ml-auto') && (col.querySelector('.ml-auto').textContent = count);
          });
          const fd = new FormData();
          fd.append('rfq_id', draggedCard.dataset.rfqId);
          fd.append('status', target);
          const res = await fetch(window.location.pathname, { method: 'POST', body: fd });
          if (!res.ok) {
            const data = await res.json();
            if (data.redirect) { window.location.href = data.redirect; return; }
            showToast(data.error || 'Update failed');
            location.reload();
          }
        });
      });

      // Reopen modal
      const modal = document.getElementById('reopen-modal');
      document.querySelectorAll('.reopen-btn').forEach(function(btn) {
        btn.addEventListener('click', function(e) {
          e.preventDefault();
          document.getElementById('reopen-rfq-id').value = btn.dataset.rfqId;
          document.getElementById('reopen-reason').value = '';
          modal.classList.remove('hidden');
          modal.classList.add('flex');
        });
      });
      document.getElementById('reopen-cancel').addEventListener('click', function() {
        modal.classList.add('hidden');
        modal.classList.remove('flex');
      });
      document.getElementById('reopen-confirm').addEventListener('click', async function() {
        const rfqId = document.getElementById('reopen-rfq-id').value;
        const stage = document.getElementById('reopen-stage').value;
        const reason = document.getElementById('reopen-reason').value.trim();
        if (!reason) { showToast('Reason is required to reopen an RFQ'); return; }
        const fd = new FormData();
        fd.append('action', 'reopen');
        fd.append('rfq_id', rfqId);
        fd.append('status', stage);
        fd.append('reason', reason);
        const res = await fetch(window.location.pathname, { method: 'POST', body: fd });
        if (res.ok) { location.reload(); }
        else { const d = await res.json(); showToast(d.error || 'Reopen failed'); }
      });
    })();
  <\/script> `])), maybeRenderHead(), columns.map((col) => renderTemplate`<button${addAttribute(col.id, "data-target")} class="nav-chip px-3 py-1.5 text-xs font-medium rounded-full border border-border hover:border-primary hover:text-primary transition-colors" data-astro-cid-ktb3mqf6>${col.label}</button>`), columns.map((col) => {
    const terminal = isTerminal(col.id);
    return renderTemplate`<div class="w-[190px] shrink-0"${addAttribute(col.id, "data-column")} data-astro-cid-ktb3mqf6> <div class="flex items-center gap-2 mb-3 px-1" data-astro-cid-ktb3mqf6> <div${addAttribute(["w-2.5 h-2.5 rounded-full", `bg-${col.color}-500`], "class:list")} data-astro-cid-ktb3mqf6></div> <h3 class="card-title text-xs" data-astro-cid-ktb3mqf6>${col.label}</h3> ${terminal && renderTemplate`<svg class="w-3.5 h-3.5 text-text-muted" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" data-astro-cid-ktb3mqf6><path stroke-linecap="round" stroke-linejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" data-astro-cid-ktb3mqf6></path></svg>`} <span class="text-xs text-text-muted ml-auto" data-astro-cid-ktb3mqf6>${rfqsByStatus[col.id].length}</span> </div> <div${addAttribute(["space-y-2 min-h-[200px] p-2 rounded-xl border border-border/50 kanban-column transition-all", terminal ? "bg-surface-elevated/30" : "bg-surface-elevated/50"], "class:list")}${addAttribute(col.id, "data-status")} data-astro-cid-ktb3mqf6> ${rfqsByStatus[col.id].map((rfq) => renderTemplate`<div${addAttribute(["bg-surface-card border border-border rounded-lg p-2.5 transition-colors kanban-card", terminal ? "cursor-default opacity-80" : "cursor-grab active:cursor-grabbing hover:border-border-hover"], "class:list")}${addAttribute(terminal ? "false" : "true", "draggable")}${addAttribute(rfq.id, "data-rfq-id")}${addAttribute(col.id, "data-rfq-status")} data-astro-cid-ktb3mqf6> <div class="flex items-center gap-1.5 mb-1" data-astro-cid-ktb3mqf6> ${terminal && renderTemplate`<svg class="w-3 h-3 text-text-muted shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" data-astro-cid-ktb3mqf6><path stroke-linecap="round" stroke-linejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" data-astro-cid-ktb3mqf6></path></svg>`} <div${addAttribute(["w-1.5 h-1.5 rounded-full shrink-0", priorityDots[rfq.priority] || priorityDots.medium], "class:list")} data-astro-cid-ktb3mqf6></div> <a${addAttribute(`/workspace/rfqs/${rfq.id}`, "href")} class="text-xs font-medium text-primary hover:underline truncate" data-astro-cid-ktb3mqf6>${rfq.rfq_number}</a> </div> ${rfq.part_name && renderTemplate`<p class="text-[11px] text-text truncate mb-0.5" data-astro-cid-ktb3mqf6>${rfq.part_name}</p>`} <div class="flex items-center justify-between text-[11px] text-text-muted" data-astro-cid-ktb3mqf6> <span class="truncate" data-astro-cid-ktb3mqf6>${rfq.company_name || "\u2014"}</span> ${rfq.estimated_value && renderTemplate`<span class="shrink-0" data-astro-cid-ktb3mqf6>${formatCurrency(Number(rfq.estimated_value), rfq.currency_code || "INR")}</span>`} </div> ${rfq.due_date && renderTemplate`<p${addAttribute(["text-[11px] mt-1", rfq.due_date < today && !["won", "lost"].includes(rfq.status) ? "text-danger" : "text-text-muted"], "class:list")} data-astro-cid-ktb3mqf6>
Due: ${(/* @__PURE__ */ new Date(rfq.due_date + "T00:00:00Z")).toLocaleDateString()} </p>`} ${terminal && renderTemplate`<button class="reopen-btn text-[10px] text-primary hover:underline mt-1"${addAttribute(rfq.id, "data-rfq-id")} data-astro-cid-ktb3mqf6>Reopen</button>`} </div>`)} </div> </div>`;
  })) })}`;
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
