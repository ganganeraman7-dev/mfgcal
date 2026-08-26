globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { _ as addAttribute, d as renderTemplate, h as maybeRenderHead, i as renderComponent, w as createAstro } from "./server_fpG5QRiL.mjs";
import { t as createComponent } from "./compiler_CVfhnrbZ.mjs";
import { t as $$WorkspaceLayout } from "./WorkspaceLayout_Kj04XMan.mjs";
import { env } from "cloudflare:workers";
//#region src/pages/workspace/documents/index.astro
var documents_exports = /* @__PURE__ */ __exportAll({
	default: () => $$Index,
	file: () => $$file,
	prerender: () => false,
	url: () => $$url
});
createAstro("https://mfgcal.com");
var $$Index = createComponent(async ($$result, $$props, $$slots) => {
	const Astro = $$result.createAstro($$props, $$slots);
	Astro.self = $$Index;
	const user = Astro.locals.user;
	const db = env.DB;
	const FILE_CATEGORIES = [
		"drawing",
		"specification",
		"quotation",
		"purchase_order",
		"invoice",
		"report",
		"certificate",
		"other"
	];
	const url = new URL(Astro.request.url);
	const filterCategory = url.searchParams.get("category") || "";
	const filterSearch = url.searchParams.get("search") || "";
	let query = "SELECT d.*, u.name as uploader_name FROM documents d JOIN users u ON d.uploaded_by = u.id WHERE d.company_id = ?";
	const params = [user.company_id];
	if (filterCategory) {
		query += " AND d.category = ?";
		params.push(filterCategory);
	}
	if (filterSearch) {
		query += " AND d.filename LIKE ?";
		params.push(`%${filterSearch}%`);
	}
	query += " ORDER BY d.created_at DESC LIMIT 50";
	const { results: documents } = await db.prepare(query).bind(...params).all();
	const statusColors = {
		draft: "bg-gray-100 text-gray-800",
		approved: "bg-green-100 text-green-800",
		locked: "bg-red-100 text-red-800",
		active: "bg-blue-100 text-blue-800"
	};
	return renderTemplate`${renderComponent($$result, "WorkspaceLayout", $$WorkspaceLayout, {
		"title": "Documents",
		"user": user
	}, { "default": ($$result) => renderTemplate`${maybeRenderHead($$result)}<div class="space-y-6"><div class="flex items-center justify-between"><h1 class="text-2xl font-bold text-gray-900">Documents</h1></div><!-- Upload Form --><div class="bg-white rounded-lg shadow p-6"><h2 class="text-lg font-semibold mb-4">Upload Document</h2><form method="POST" action="/workspace/api/documents/upload" enctype="multipart/form-data" class="flex items-end gap-4 flex-wrap"><div><label class="text-sm text-gray-600">File</label><input type="file" name="file" required class="block text-sm border rounded px-2 py-1"></div><div><label class="text-sm text-gray-600">Category</label><select name="category" required class="block border rounded px-2 py-1 text-sm">${FILE_CATEGORIES.map((c) => renderTemplate`<option${addAttribute(c, "value")}>${c.replace("_", " ")}</option>`)}</select></div><div><label class="text-sm text-gray-600">RFQ (optional)</label><input type="text" name="rfq_id" placeholder="RFQ ID" class="block border rounded px-2 py-1 text-sm"></div><button type="submit" class="px-4 py-2 rounded-md text-sm font-medium bg-indigo-600 text-white hover:bg-indigo-700">Upload</button></form></div><!-- Filters --><form class="flex gap-4 items-end"><div><label class="text-sm text-gray-600">Category</label><select name="category" class="block border rounded px-2 py-1 text-sm"><option value="">All</option>${FILE_CATEGORIES.map((c) => renderTemplate`<option${addAttribute(c, "value")}${addAttribute(c === filterCategory, "selected")}>${c.replace("_", " ")}</option>`)}</select></div><div><label class="text-sm text-gray-600">Search</label><input type="text" name="search"${addAttribute(filterSearch, "value")} placeholder="Filename..." class="block border rounded px-2 py-1 text-sm"></div><button type="submit" class="px-4 py-2 rounded-md text-sm font-medium bg-gray-600 text-white hover:bg-gray-700">Filter</button></form><!-- Document List --><div class="bg-white rounded-lg shadow overflow-hidden"><table class="min-w-full divide-y divide-gray-200"><thead class="bg-gray-50"><tr><th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Filename</th><th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Category</th><th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Version</th><th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Status</th><th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Uploaded By</th><th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Date</th><th class="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Actions</th></tr></thead><tbody class="bg-white divide-y divide-gray-200">${documents.map((d) => renderTemplate`<tr><td class="px-6 py-4 text-sm font-medium">${d.filename}</td><td class="px-6 py-4 text-sm">${d.category}</td><td class="px-6 py-4 text-sm">v${d.version}</td><td class="px-6 py-4"><span${addAttribute(`px-2 py-1 rounded-full text-xs font-medium ${statusColors[d.status] || "bg-gray-100 text-gray-800"}`, "class")}>${d.status}</span></td><td class="px-6 py-4 text-sm">${d.uploader_name}</td><td class="px-6 py-4 text-sm">${d.created_at?.split("T")[0]}</td><td class="px-6 py-4 flex gap-2"><a${addAttribute(`/workspace/api/documents/${d.id}/download`, "href")} class="text-indigo-600 hover:underline text-sm">Download</a><form method="POST"${addAttribute(`/workspace/api/documents/${d.id}/lock`, "action")}><button class="text-red-600 hover:underline text-sm">Lock</button></form></td></tr>`)}</tbody></table>${documents.length === 0 && renderTemplate`<p class="p-6 text-sm text-gray-500">No documents found.</p>`}</div></div>` })}`;
}, "C:/Sheet Metal Calculator/src/pages/workspace/documents/index.astro", void 0);
var $$file = "C:/Sheet Metal Calculator/src/pages/workspace/documents/index.astro";
var $$url = "/workspace/documents/";
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/documents/index@_@astro
var page = () => documents_exports;
//#endregion
export { page };
