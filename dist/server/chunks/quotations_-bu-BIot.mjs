globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { _ as addAttribute, d as renderTemplate, h as maybeRenderHead, i as renderComponent, w as createAstro } from "./server_fpG5QRiL.mjs";
import { t as createComponent } from "./compiler_CVfhnrbZ.mjs";
import { t as $$WorkspaceLayout } from "./WorkspaceLayout_Kj04XMan.mjs";
import { env } from "cloudflare:workers";
//#region src/pages/workspace/rfqs/[id]/quotations.astro
var quotations_exports = /* @__PURE__ */ __exportAll({
	default: () => $$Quotations,
	file: () => $$file,
	prerender: () => false,
	url: () => $$url
});
createAstro("https://mfgcal.com");
var $$Quotations = createComponent(async ($$result, $$props, $$slots) => {
	const Astro = $$result.createAstro($$props, $$slots);
	Astro.self = $$Quotations;
	const { id } = Astro.params;
	const user = Astro.locals.user;
	const db = env.DB;
	const rfq = await db.prepare("SELECT internal_rfq_number, part_name FROM rfqs WHERE id = ? AND company_id = ?").bind(id, user.company_id).first();
	if (!rfq) return Astro.redirect("/workspace/rfqs/");
	const { results: quotations } = await db.prepare("SELECT * FROM quotations WHERE rfq_id = ? AND company_id = ? ORDER BY revision DESC").bind(id, user.company_id).all();
	const statusColors = {
		draft: "bg-gray-100 text-gray-800",
		approved: "bg-green-100 text-green-800",
		rejected: "bg-red-100 text-red-800",
		submitted: "bg-blue-100 text-blue-800",
		rework: "bg-yellow-100 text-yellow-800"
	};
	return renderTemplate`${renderComponent($$result, "WorkspaceLayout", $$WorkspaceLayout, {
		"title": "Quotations",
		"user": user
	}, { "default": ($$result) => renderTemplate`${maybeRenderHead($$result)}<div class="space-y-6"><div class="flex items-center justify-between"><div><h1 class="text-2xl font-bold text-gray-900">Quotations — ${rfq.internal_rfq_number}</h1><p class="text-sm text-gray-500">${rfq.part_name}</p></div><a${addAttribute(`/workspace/rfqs/${id}/quotations/new/`, "href")} class="px-4 py-2 rounded-md text-sm font-medium bg-indigo-600 text-white hover:bg-indigo-700">Create Quotation</a></div><div class="bg-white rounded-lg shadow overflow-hidden"><table class="min-w-full divide-y divide-gray-200"><thead class="bg-gray-50"><tr><th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Number</th><th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Revision</th><th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Price</th><th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Status</th><th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Date</th><th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Actions</th></tr></thead><tbody class="bg-white divide-y divide-gray-200">${quotations.map((q) => renderTemplate`<tr><td class="px-6 py-4 text-sm font-medium">${q.quotation_number}</td><td class="px-6 py-4 text-sm">Rev ${q.revision}</td><td class="px-6 py-4 text-sm">${q.quoted_price}</td><td class="px-6 py-4"><span${addAttribute(`px-2 py-1 rounded-full text-xs font-medium ${statusColors[q.status] || "bg-gray-100 text-gray-800"}`, "class")}>${q.status}</span></td><td class="px-6 py-4 text-sm">${q.created_at?.split("T")[0]}</td><td class="px-6 py-4 flex gap-2"><a${addAttribute(`/workspace/rfqs/${id}/quotations/${q.id}/`, "href")} class="text-indigo-600 hover:underline text-sm">View</a>${q.status === "draft" && renderTemplate`<form method="POST"${addAttribute(`/workspace/api/quotations/${q.id}/submit`, "action")}><button class="text-blue-600 hover:underline text-sm">Submit</button></form>`}</td></tr>`)}</tbody></table>${quotations.length === 0 && renderTemplate`<p class="p-6 text-sm text-gray-500">No quotations yet. Create one from an approved cost sheet.</p>`}</div>${quotations.length > 1 && renderTemplate`<div class="bg-white rounded-lg shadow p-6"><h2 class="text-lg font-semibold mb-4">Revision Comparison</h2><table class="min-w-full divide-y divide-gray-200"><thead><tr><th class="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Rev</th><th class="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Price</th><th class="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Status</th></tr></thead><tbody class="divide-y divide-gray-200">${quotations.map((q) => renderTemplate`<tr><td class="px-4 py-2 text-sm">Rev ${q.revision}</td><td class="px-4 py-2 text-sm">${q.quoted_price}</td><td class="px-4 py-2 text-sm">${q.status}</td></tr>`)}</tbody></table></div>`}</div>` })}`;
}, "C:/Sheet Metal Calculator/src/pages/workspace/rfqs/[id]/quotations.astro", void 0);
var $$file = "C:/Sheet Metal Calculator/src/pages/workspace/rfqs/[id]/quotations.astro";
var $$url = "/workspace/rfqs/[id]/quotations/";
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/rfqs/[id]/quotations@_@astro
var page = () => quotations_exports;
//#endregion
export { page };
