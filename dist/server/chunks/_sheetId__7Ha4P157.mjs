globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { _ as addAttribute, d as renderTemplate, h as maybeRenderHead, i as renderComponent, w as createAstro } from "./server_fpG5QRiL.mjs";
import { t as createComponent } from "./compiler_CVfhnrbZ.mjs";
import { t as $$WorkspaceLayout } from "./WorkspaceLayout_vltqn-pJ.mjs";
import { env } from "cloudflare:workers";
//#region src/pages/workspace/rfqs/[id]/costing/[sheetId].astro
var _sheetId__exports = /* @__PURE__ */ __exportAll({
	default: () => $$SheetId,
	file: () => $$file,
	prerender: () => false,
	url: () => $$url
});
createAstro("https://mfgcal.com");
var $$SheetId = createComponent(async ($$result, $$props, $$slots) => {
	const Astro = $$result.createAstro($$props, $$slots);
	Astro.self = $$SheetId;
	const { id, sheetId } = Astro.params;
	const user = Astro.locals.user;
	const db = env.DB;
	if (Astro.request.method === "POST") {
		const form = await Astro.request.formData();
		const action = form.get("action");
		if (action === "save") {
			const margin = form.get("margin_percent");
			await db.prepare("UPDATE cost_sheets SET margin_percent = ?, updated_at = datetime() WHERE id = ? AND company_id = ?").bind(margin, sheetId, user.company_id).run();
		} else if (action === "submit") await db.prepare("UPDATE cost_sheets SET status = 'submitted', updated_at = datetime() WHERE id = ? AND company_id = ?").bind(sheetId, user.company_id).run();
		else if (action === "approve") await db.prepare("UPDATE cost_sheets SET status = 'approved', updated_at = datetime() WHERE id = ? AND company_id = ?").bind(sheetId, user.company_id).run();
		else if (action === "reject") await db.prepare("UPDATE cost_sheets SET status = 'rejected', updated_at = datetime() WHERE id = ? AND company_id = ?").bind(sheetId, user.company_id).run();
		return Astro.redirect(`/workspace/rfqs/${id}/costing/${sheetId}/`);
	}
	const sheet = await db.prepare("SELECT * FROM cost_sheets WHERE id = ? AND company_id = ?").bind(sheetId, user.company_id).first();
	if (!sheet) return Astro.redirect(`/workspace/rfqs/${id}/costing/`);
	const rfq = await db.prepare("SELECT internal_rfq_number, part_name FROM rfqs WHERE id = ? AND company_id = ?").bind(id, user.company_id).first();
	const { results: materials } = await db.prepare("SELECT * FROM cost_sheet_materials WHERE cost_sheet_id = ?").bind(sheetId).all();
	const { results: processes } = await db.prepare("SELECT * FROM cost_sheet_processes WHERE cost_sheet_id = ?").bind(sheetId).all();
	const { results: tools } = await db.prepare("SELECT * FROM cost_sheet_tools WHERE cost_sheet_id = ?").bind(sheetId).all();
	const { results: bop } = await db.prepare("SELECT * FROM cost_sheet_bop WHERE cost_sheet_id = ?").bind(sheetId).all();
	const statusColors = {
		draft: "bg-gray-100 text-gray-800",
		approved: "bg-green-100 text-green-800",
		rejected: "bg-red-100 text-red-800",
		submitted: "bg-blue-100 text-blue-800",
		rework: "bg-yellow-100 text-yellow-800"
	};
	const isManagement = user.role === "management" || user.role === "admin" || user.role === "sales";
	return renderTemplate`${renderComponent($$result, "WorkspaceLayout", $$WorkspaceLayout, {
		"title": `Cost Sheet v${sheet.version}`,
		"user": user
	}, { "default": ($$result) => renderTemplate`${maybeRenderHead($$result)}<div class="space-y-6"><div class="flex items-center justify-between"><div><h1 class="text-2xl font-bold text-gray-900">Cost Sheet v${sheet.version}</h1><p class="text-sm text-gray-500">${rfq?.internal_rfq_number} — ${rfq?.part_name}</p></div><span${addAttribute(`px-3 py-1 rounded-full text-sm font-medium ${statusColors[sheet.status] || "bg-gray-100 text-gray-800"}`, "class")}>${sheet.status}</span></div><!-- Materials --><div class="bg-white rounded-lg shadow p-6"><h2 class="text-lg font-semibold mb-4">Material Costs</h2><table class="min-w-full divide-y divide-gray-200"><thead><tr><th class="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Material</th><th class="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Grade</th><th class="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Qty</th><th class="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Rate</th><th class="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Cost</th></tr></thead><tbody class="divide-y divide-gray-200">${materials.map((m) => renderTemplate`<tr><td class="px-4 py-2 text-sm">${m.material_name}</td><td class="px-4 py-2 text-sm">${m.grade}</td><td class="px-4 py-2 text-sm">${m.quantity}</td><td class="px-4 py-2 text-sm">${m.rate}</td><td class="px-4 py-2 text-sm">${m.total_cost}</td></tr>`)}</tbody></table>${materials.length === 0 && renderTemplate`<p class="text-sm text-gray-500 mt-2">No materials added.</p>`}</div><!-- Processes --><div class="bg-white rounded-lg shadow p-6"><h2 class="text-lg font-semibold mb-4">Process Costs</h2><table class="min-w-full divide-y divide-gray-200"><thead><tr><th class="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Process</th><th class="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Cycle Time</th><th class="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Rate/hr</th><th class="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Cost</th></tr></thead><tbody class="divide-y divide-gray-200">${processes.map((p) => renderTemplate`<tr><td class="px-4 py-2 text-sm">${p.process_name}</td><td class="px-4 py-2 text-sm">${p.cycle_time}</td><td class="px-4 py-2 text-sm">${p.rate_per_hour}</td><td class="px-4 py-2 text-sm">${p.total_cost}</td></tr>`)}</tbody></table>${processes.length === 0 && renderTemplate`<p class="text-sm text-gray-500 mt-2">No processes added.</p>`}</div><!-- Tools --><div class="bg-white rounded-lg shadow p-6"><h2 class="text-lg font-semibold mb-4">Tool Costs</h2><table class="min-w-full divide-y divide-gray-200"><thead><tr><th class="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Tool</th><th class="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Life</th><th class="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Cost</th></tr></thead><tbody class="divide-y divide-gray-200">${tools.map((t) => renderTemplate`<tr><td class="px-4 py-2 text-sm">${t.tool_name}</td><td class="px-4 py-2 text-sm">${t.tool_life}</td><td class="px-4 py-2 text-sm">${t.amortized_cost}</td></tr>`)}</tbody></table>${tools.length === 0 && renderTemplate`<p class="text-sm text-gray-500 mt-2">No tools added.</p>`}</div><!-- BOP --><div class="bg-white rounded-lg shadow p-6"><h2 class="text-lg font-semibold mb-4">BOP Costs</h2><table class="min-w-full divide-y divide-gray-200"><thead><tr><th class="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Item</th><th class="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Qty</th><th class="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Cost</th></tr></thead><tbody class="divide-y divide-gray-200">${bop.map((b) => renderTemplate`<tr><td class="px-4 py-2 text-sm">${b.item_name}</td><td class="px-4 py-2 text-sm">${b.quantity}</td><td class="px-4 py-2 text-sm">${b.total_cost}</td></tr>`)}</tbody></table>${bop.length === 0 && renderTemplate`<p class="text-sm text-gray-500 mt-2">No BOP items.</p>`}</div><!-- Summary & Actions --><div class="bg-white rounded-lg shadow p-6"><h2 class="text-lg font-semibold mb-4">Summary</h2><div class="grid grid-cols-2 md:grid-cols-4 gap-4 mb-4"><div><p class="text-xs text-gray-500">Packaging</p><p class="font-medium">${sheet.packaging_cost ?? "—"}</p></div><div><p class="text-xs text-gray-500">Logistics</p><p class="font-medium">${sheet.logistics_cost ?? "—"}</p></div><div><p class="text-xs text-gray-500">Overhead</p><p class="font-medium">${sheet.overhead_cost ?? "—"}</p></div><div><p class="text-xs text-gray-500">Total Cost/Part</p><p class="text-xl font-bold">${sheet.total_cost ?? "—"}</p></div></div><form method="POST" class="flex items-end gap-4 flex-wrap"><div><label class="text-sm text-gray-600">Margin %</label><input type="number" name="margin_percent"${addAttribute(sheet.margin_percent ?? 15, "value")} step="0.5" class="block w-24 border rounded px-2 py-1 text-sm"></div><div><p class="text-xs text-gray-500">Final Price</p><p class="text-xl font-bold text-green-700">${sheet.final_price ?? "—"}</p></div><div class="flex gap-2 ml-auto"><button type="submit" name="action" value="save" class="px-4 py-2 rounded-md text-sm font-medium bg-gray-600 text-white hover:bg-gray-700">Save</button>${sheet.status === "draft" && renderTemplate`<button type="submit" name="action" value="submit" class="px-4 py-2 rounded-md text-sm font-medium bg-blue-600 text-white hover:bg-blue-700">Submit for Approval</button>`}${isManagement && sheet.status === "submitted" && renderTemplate`<button type="submit" name="action" value="approve" class="px-4 py-2 rounded-md text-sm font-medium bg-green-600 text-white hover:bg-green-700">Approve</button>`}${isManagement && sheet.status === "submitted" && renderTemplate`<button type="submit" name="action" value="reject" class="px-4 py-2 rounded-md text-sm font-medium bg-red-600 text-white hover:bg-red-700">Reject</button>`}</div></form></div></div>` })}`;
}, "C:/Sheet Metal Calculator/src/pages/workspace/rfqs/[id]/costing/[sheetId].astro", void 0);
var $$file = "C:/Sheet Metal Calculator/src/pages/workspace/rfqs/[id]/costing/[sheetId].astro";
var $$url = "/workspace/rfqs/[id]/costing/[sheetId]/";
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/rfqs/[id]/costing/[sheetId]@_@astro
var page = () => _sheetId__exports;
//#endregion
export { page };
