globalThis.process ??= {}; globalThis.process.env ??= {};
import { c as createAstro, a as createComponent, f as renderComponent, r as renderTemplate, m as maybeRenderHead, b as addAttribute } from '../../../chunks/astro/server_mi8S-P_H.mjs';
import { $ as $$WorkspaceLayout } from '../../../chunks/WorkspaceLayout_Bf7zAoo6.mjs';
export { renderers } from '../../../renderers.mjs';

const $$Astro = createAstro("https://mfgcal.com");
const prerender = false;
const $$Intelligence = createComponent(async ($$result, $$props, $$slots) => {
  const Astro2 = $$result.createAstro($$Astro, $$props, $$slots);
  Astro2.self = $$Intelligence;
  const user = Astro2.locals.user;
  const db = Astro2.locals.runtime.env.DB;
  const { results: customers } = await db.prepare(`
  SELECT c.id, c.company_name, c.health_score, c.status,
    COUNT(r.id) as total_rfqs,
    SUM(CASE WHEN o.outcome = 'won' THEN o.final_value ELSE 0 END) as total_revenue
  FROM customers c
  LEFT JOIN rfqs r ON r.customer_id = c.id
  LEFT JOIN rfq_outcomes o ON o.rfq_id = r.id
  WHERE c.company_id = ?
  GROUP BY c.id
  ORDER BY total_revenue DESC
`).bind(user.company_id).all();
  const total = customers.length;
  const active = customers.filter((c) => c.status === "active").length;
  const cooling = customers.filter((c) => c.status === "cooling").length;
  const dormant = customers.filter((c) => c.status === "dormant").length;
  const atRisk = customers.filter((c) => (c.health_score ?? 100) < 40).length;
  const statusColors = { active: "bg-green-100 text-green-800", cooling: "bg-yellow-100 text-yellow-800", dormant: "bg-gray-100 text-gray-800", churned: "bg-red-100 text-red-800" };
  return renderTemplate`${renderComponent($$result, "WorkspaceLayout", $$WorkspaceLayout, { "title": "Customer Intelligence" }, { "default": async ($$result2) => renderTemplate` ${maybeRenderHead()}<div class="space-y-6"> <h1 class="text-2xl font-bold text-gray-900">Customer Intelligence</h1> <div class="grid grid-cols-2 md:grid-cols-5 gap-4"> <div class="bg-white rounded-lg shadow p-6"><p class="text-sm text-gray-500">Total</p><p class="text-2xl font-bold">${total}</p></div> <div class="bg-white rounded-lg shadow p-6"><p class="text-sm text-gray-500">Active</p><p class="text-2xl font-bold text-green-600">${active}</p></div> <div class="bg-white rounded-lg shadow p-6"><p class="text-sm text-gray-500">Cooling</p><p class="text-2xl font-bold text-yellow-600">${cooling}</p></div> <div class="bg-white rounded-lg shadow p-6"><p class="text-sm text-gray-500">Dormant</p><p class="text-2xl font-bold text-gray-600">${dormant}</p></div> <div class="bg-white rounded-lg shadow p-6"><p class="text-sm text-gray-500">At Risk</p><p class="text-2xl font-bold text-red-600">${atRisk}</p></div> </div> ${atRisk > 0 && renderTemplate`<div class="bg-red-50 border border-red-200 rounded-lg p-4"> <h2 class="text-sm font-semibold text-red-800 mb-2">⚠ At-Risk Alerts</h2> <ul class="text-sm text-red-700 space-y-1"> ${customers.filter((c) => (c.health_score ?? 100) < 40).map((c) => renderTemplate`<li>${c.company_name} — Health Score: ${c.health_score}</li>`)} </ul> </div>`} <div class="bg-white rounded-lg shadow overflow-hidden"> <table class="min-w-full divide-y divide-gray-200"> <thead class="bg-gray-50"> <tr> <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Customer</th> <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Status</th> <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Health</th> <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">RFQs</th> <th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Revenue</th> </tr> </thead> <tbody class="bg-white divide-y divide-gray-200"> ${customers.map((c) => renderTemplate`<tr> <td class="px-6 py-4 text-sm font-medium">${c.company_name}</td> <td class="px-6 py-4"><span${addAttribute(`px-2 py-1 rounded-full text-xs font-medium ${statusColors[c.status] || "bg-gray-100 text-gray-800"}`, "class")}>${c.status}</span></td> <td class="px-6 py-4 text-sm">${c.health_score ?? "\u2014"}</td> <td class="px-6 py-4 text-sm">${c.total_rfqs}</td> <td class="px-6 py-4 text-sm">${c.total_revenue ?? 0}</td> </tr>`)} </tbody> </table> </div> </div> ` })}`;
}, "C:/Sheet Metal Calculator/src/pages/workspace/customers/intelligence.astro", void 0);

const $$file = "C:/Sheet Metal Calculator/src/pages/workspace/customers/intelligence.astro";
const $$url = "/workspace/customers/intelligence/";

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  default: $$Intelligence,
  file: $$file,
  prerender,
  url: $$url
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
