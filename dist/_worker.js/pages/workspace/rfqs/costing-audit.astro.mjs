globalThis.process ??= {}; globalThis.process.env ??= {};
import { c as createAstro, a as createComponent, f as renderComponent, r as renderTemplate, m as maybeRenderHead, b as addAttribute } from '../../../chunks/astro/server_mi8S-P_H.mjs';
import { $ as $$WorkspaceLayout } from '../../../chunks/WorkspaceLayout_Bt10In9T.mjs';
export { renderers } from '../../../renderers.mjs';

const $$Astro = createAstro("https://mfgcal.com");
const prerender = false;
const $$CostingAudit = createComponent(async ($$result, $$props, $$slots) => {
  const Astro2 = $$result.createAstro($$Astro, $$props, $$slots);
  Astro2.self = $$CostingAudit;
  const user = Astro2.locals.user;
  const can = Astro2.locals.can;
  if (!can("reports", "view")) return Astro2.redirect("/workspace/403");
  const db = Astro2.locals.runtime.env.DB;
  const invalidRfqs = await db.prepare(`
  SELECT r.id, r.rfq_number, r.part_name, r.status, r.updated_at,
    c.company_name,
    (SELECT COUNT(*) FROM rfq_review_categories rc WHERE rc.rfq_id = r.id) as review_count,
    (SELECT COUNT(*) FROM rfq_review_categories rc WHERE rc.rfq_id = r.id AND rc.is_required = 1 AND rc.status = 'completed') as completed_count,
    (SELECT COUNT(*) FROM rfq_review_categories rc WHERE rc.rfq_id = r.id AND rc.is_required = 1) as required_count,
    (SELECT rc.status FROM rfq_review_categories rc WHERE rc.rfq_id = r.id AND rc.category_key = 'management' LIMIT 1) as mgmt_status
  FROM rfqs r
  LEFT JOIN customers c ON r.customer_id = c.id
  WHERE r.user_id = ? AND r.status IN ('quote_ready', 'quote_sent')
  ORDER BY r.updated_at DESC
`).bind(user.id).all();
  const flagged = invalidRfqs.results.filter((r) => {
    if (r.review_count === 0) return true;
    if (r.required_count === 0) return true;
    if (r.completed_count < r.required_count) return true;
    if (r.mgmt_status !== "completed") return true;
    return false;
  });
  const clean = invalidRfqs.results.filter((r) => !flagged.includes(r));
  const statusLabel = { quote_ready: "Quote Ready", quote_sent: "Quote Sent" };
  return renderTemplate`${renderComponent($$result, "WorkspaceLayout", $$WorkspaceLayout, { "title": "Costing Audit Report", "user": user }, { "default": async ($$result2) => renderTemplate` ${maybeRenderHead()}<div class="space-y-6"> <div> <a href="/workspace/rfqs" class="text-sm text-text-muted hover:text-primary transition-colors">← RFQs</a> <h1 class="heading-1-workspace mt-1">Costing Audit Report</h1> <p class="text-text-muted text-sm mt-1">RFQs in Quote Ready or Quote Sent that may have bypassed costing workflow validation.</p> </div> <!-- Summary --> <div class="grid grid-cols-1 sm:grid-cols-3 gap-4"> <div class="bg-surface-card border border-border rounded-xl p-4"> <p class="text-2xl font-bold text-text">${invalidRfqs.results.length}</p> <p class="text-xs text-text-muted">Total in Quote Ready / Quote Sent</p> </div> <div class="bg-surface-card border border-danger/30 rounded-xl p-4"> <p class="text-2xl font-bold text-danger">${flagged.length}</p> <p class="text-xs text-text-muted">Invalid (missing/incomplete reviews)</p> </div> <div class="bg-surface-card border border-success/30 rounded-xl p-4"> <p class="text-2xl font-bold text-success">${clean.length}</p> <p class="text-xs text-text-muted">Valid (all reviews complete)</p> </div> </div> <!-- Flagged Records --> ${flagged.length > 0 && renderTemplate`<div class="bg-surface-card border border-border rounded-xl overflow-hidden"> <div class="p-4 border-b border-border flex items-center gap-2"> <svg class="w-5 h-5 text-danger" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"></path></svg> <h2 class="heading-2-workspace">Flagged RFQs — Invalid Workflow Records</h2> </div> <div class="overflow-x-auto"> <table class="w-full text-sm"> <thead class="bg-surface text-text-muted text-xs uppercase"> <tr> <th class="px-4 py-3 text-left">RFQ #</th> <th class="px-4 py-3 text-left">Part</th> <th class="px-4 py-3 text-left">Customer</th> <th class="px-4 py-3 text-left">Status</th> <th class="px-4 py-3 text-left">Issue</th> <th class="px-4 py-3 text-left">Action</th> </tr> </thead> <tbody class="divide-y divide-border"> ${flagged.map((r) => {
    let issue = "";
    if (r.review_count === 0) issue = "No Costing Review Dashboard";
    else if (r.required_count === 0) issue = "No mandatory categories";
    else if (r.mgmt_status !== "completed") issue = `Management: ${r.mgmt_status || "missing"}`;
    else issue = `${r.completed_count}/${r.required_count} reviews completed`;
    return renderTemplate`<tr class="hover:bg-surface"> <td class="px-4 py-3 font-medium text-text">${r.rfq_number}</td> <td class="px-4 py-3 text-text-muted">${r.part_name || "\u2014"}</td> <td class="px-4 py-3 text-text-muted">${r.company_name || "\u2014"}</td> <td class="px-4 py-3"><span class="text-xs px-2 py-0.5 rounded-full bg-cyan-500/10 text-cyan-400">${statusLabel[r.status]}</span></td> <td class="px-4 py-3"><span class="text-xs px-2 py-0.5 rounded-full bg-danger/10 text-danger">${issue}</span></td> <td class="px-4 py-3"><a${addAttribute(`/workspace/rfqs/${r.id}`, "href")} class="text-primary hover:underline text-xs">View →</a></td> </tr>`;
  })} </tbody> </table> </div> </div>`} ${flagged.length === 0 && renderTemplate`<div class="bg-surface-card border border-success/30 rounded-xl p-8 text-center"> <svg class="w-10 h-10 text-success mx-auto mb-2" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg> <p class="text-text font-medium">All RFQs in Quote Ready / Quote Sent have valid costing reviews.</p> </div>`} </div> ` })}`;
}, "C:/Sheet Metal Calculator/src/pages/workspace/rfqs/costing-audit.astro", void 0);

const $$file = "C:/Sheet Metal Calculator/src/pages/workspace/rfqs/costing-audit.astro";
const $$url = "/workspace/rfqs/costing-audit/";

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  default: $$CostingAudit,
  file: $$file,
  prerender,
  url: $$url
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
