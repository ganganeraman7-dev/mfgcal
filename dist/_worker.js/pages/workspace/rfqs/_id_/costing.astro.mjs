globalThis.process ??= {}; globalThis.process.env ??= {};
import { c as createAstro, a as createComponent, f as renderComponent, r as renderTemplate, m as maybeRenderHead, b as addAttribute } from '../../../../chunks/astro/server_mi8S-P_H.mjs';
import { $ as $$WorkspaceLayout } from '../../../../chunks/WorkspaceLayout_Bt10In9T.mjs';
export { renderers } from '../../../../renderers.mjs';

const $$Astro = createAstro("https://mfgcal.com");
const prerender = false;
const $$Index = createComponent(async ($$result, $$props, $$slots) => {
  const Astro2 = $$result.createAstro($$Astro, $$props, $$slots);
  Astro2.self = $$Index;
  const { id } = Astro2.params;
  const user = Astro2.locals.user;
  const db = Astro2.locals.runtime.env.DB;
  const rfq = await db.prepare("SELECT internal_rfq_number, part_name FROM rfqs WHERE id = ? AND company_id = ?").bind(id, user.company_id).first();
  if (!rfq) return Astro2.redirect("/workspace/rfqs");
  const { results: sheets } = await db.prepare("SELECT * FROM cost_sheets WHERE rfq_id = ? AND company_id = ? ORDER BY version DESC").bind(id, user.company_id).all();
  const statusColors = { draft: "bg-gray-100 text-gray-800", approved: "bg-green-100 text-green-800", rejected: "bg-red-100 text-red-800", submitted: "bg-blue-100 text-blue-800", rework: "bg-yellow-100 text-yellow-800" };
  return renderTemplate`${renderComponent($$result, "WorkspaceLayout", $$WorkspaceLayout, { "title": "Costing" }, { "default": async ($$result2) => renderTemplate` ${maybeRenderHead()}<div class="space-y-6"> <div class="flex items-center justify-between"> <div> <h1 class="text-2xl font-bold text-gray-900">Costing — ${rfq.internal_rfq_number}</h1> <p class="text-sm text-gray-500">${rfq.part_name}</p> </div> <a${addAttribute(`/workspace/rfqs/${id}/costing/new`, "href")} class="px-4 py-2 rounded-md text-sm font-medium bg-indigo-600 text-white hover:bg-indigo-700">New Cost Sheet</a> </div> ${sheets.length > 0 && renderTemplate`<div class="grid grid-cols-1 md:grid-cols-3 gap-4"> <div class="bg-white rounded-lg shadow p-6"> <p class="text-sm text-gray-500">Total Cost</p> <p class="text-2xl font-bold">${sheets[0].total_cost ?? "\u2014"}</p> </div> <div class="bg-white rounded-lg shadow p-6"> <p class="text-sm text-gray-500">Margin</p> <p class="text-2xl font-bold">${sheets[0].margin_percent ?? "\u2014"}%</p> </div> <div class="bg-white rounded-lg shadow p-6"> <p class="text-sm text-gray-500">Final Price</p> <p class="text-2xl font-bold">${sheets[0].final_price ?? "\u2014"}</p> </div> </div>`} <div class="bg-white rounded-lg shadow overflow-hidden"> <table class="min-w-full divide-y divide-gray-200"> <thead class="bg-gray-50"> <tr> <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Version</th> <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Status</th> <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Total Cost</th> <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Final Price</th> <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Actions</th> </tr> </thead> <tbody class="bg-white divide-y divide-gray-200"> ${sheets.map((s) => renderTemplate`<tr> <td class="px-6 py-4 text-sm">v${s.version}</td> <td class="px-6 py-4"><span${addAttribute(`px-2 py-1 rounded-full text-xs font-medium ${statusColors[s.status] || "bg-gray-100 text-gray-800"}`, "class")}>${s.status}</span></td> <td class="px-6 py-4 text-sm">${s.total_cost ?? "\u2014"}</td> <td class="px-6 py-4 text-sm">${s.final_price ?? "\u2014"}</td> <td class="px-6 py-4"><a${addAttribute(`/workspace/rfqs/${id}/costing/${s.id}`, "href")} class="text-indigo-600 hover:underline text-sm">View</a></td> </tr>`)} </tbody> </table> ${sheets.length === 0 && renderTemplate`<p class="p-6 text-sm text-gray-500">No cost sheets yet.</p>`} </div> </div> ` })}`;
}, "C:/Sheet Metal Calculator/src/pages/workspace/rfqs/[id]/costing/index.astro", void 0);

const $$file = "C:/Sheet Metal Calculator/src/pages/workspace/rfqs/[id]/costing/index.astro";
const $$url = "/workspace/rfqs/[id]/costing/";

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  default: $$Index,
  file: $$file,
  prerender,
  url: $$url
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
