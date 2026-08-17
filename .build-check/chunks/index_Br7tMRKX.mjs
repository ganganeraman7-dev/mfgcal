globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { _ as addAttribute, d as renderTemplate, h as maybeRenderHead, i as renderComponent, w as createAstro } from "./server_fpG5QRiL.mjs";
import { t as createComponent } from "./compiler_CVfhnrbZ.mjs";
import { t as $$WorkspaceLayout } from "./WorkspaceLayout_ByB2aCmk.mjs";
import { env } from "cloudflare:workers";
//#region src/pages/workspace/calculations/index.astro
var calculations_exports = /* @__PURE__ */ __exportAll({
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
	const search = Astro.url.searchParams.get("q") || "";
	const typeFilter = Astro.url.searchParams.get("type") || "";
	let query = "SELECT sc.*, p.project_name as project_name FROM saved_calculations sc LEFT JOIN projects p ON sc.project_id = p.id WHERE sc.company_id = ?";
	const params = [user.company_id];
	if (typeFilter) {
		query += " AND sc.calculator_type = ?";
		params.push(typeFilter);
	}
	if (search) {
		query += " AND (sc.name LIKE ? OR sc.calculator_type LIKE ?)";
		params.push(`%${search}%`, `%${search}%`);
	}
	query += " ORDER BY sc.created_at DESC";
	const calculations = await db.prepare(query).bind(...params).all();
	if (Astro.request.method === "POST") {
		const id = (await Astro.request.formData()).get("id")?.toString();
		if (id) {
			await db.prepare("DELETE FROM saved_calculations WHERE id = ? AND company_id = ?").bind(id, user.company_id).run();
			return Astro.redirect("/workspace/calculations/");
		}
	}
	const calcTypes = (await db.prepare("SELECT DISTINCT calculator_type FROM saved_calculations WHERE company_id = ?").bind(user.company_id).all()).results.map((r) => r.calculator_type);
	return renderTemplate`${renderComponent($$result, "WorkspaceLayout", $$WorkspaceLayout, {
		"title": "Saved Calculations",
		"user": user
	}, { "default": ($$result) => renderTemplate`${maybeRenderHead($$result)}<div class="space-y-6"><div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"><div><h1 class="heading-1-workspace">Saved Calculations</h1><p class="text-text-muted text-sm mt-1">${calculations.results.length} saved calculation${calculations.results.length !== 1 ? "s" : ""}</p></div><a href="/" class="inline-flex items-center gap-2 px-4 py-2.5 bg-primary hover:bg-primary-hover text-white rounded-lg text-sm font-medium transition-colors"><svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M4 7V4h16v3M9 20h6M12 4v16"></path></svg>Open Calculators</a></div><!-- Search & Filter --><div class="flex flex-col sm:flex-row gap-3"><form method="GET" class="relative flex-1"><svg class="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"></circle><path d="M21 21l-4.35-4.35"></path></svg><input type="text" name="q"${addAttribute(search, "value")} placeholder="Search calculations..." class="w-full pl-10 pr-4 py-2.5 bg-surface-card border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors">${typeFilter && renderTemplate`<input type="hidden" name="type"${addAttribute(typeFilter, "value")}>`}</form>${calcTypes.length > 0 && renderTemplate`<div class="flex gap-2 flex-wrap"><a href="/workspace/calculations/"${addAttribute(["px-3 py-2 rounded-lg text-xs border transition-colors", !typeFilter ? "border-primary bg-primary/10 text-primary" : "border-border text-text-muted hover:text-text"], "class:list")}>All</a>${calcTypes.map((t) => renderTemplate`<a${addAttribute(`/workspace/calculations/?type=${encodeURIComponent(t)}${search ? `&q=${encodeURIComponent(search)}` : ""}`, "href")}${addAttribute(["px-3 py-2 rounded-lg text-xs border transition-colors", typeFilter === t ? "border-primary bg-primary/10 text-primary" : "border-border text-text-muted hover:text-text"], "class:list")}>${t}</a>`)}</div>`}</div><!-- Calculations List -->${calculations.results.length === 0 ? renderTemplate`<div class="text-center py-16 bg-surface-card border border-border rounded-xl"><div class="w-16 h-16 bg-surface-elevated rounded-full flex items-center justify-center mx-auto mb-4"><svg class="w-8 h-8 text-text-muted" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5"><path d="M4 7V4h16v3M9 20h6M12 4v16"></path></svg></div><p class="text-text-muted">${search ? "No calculations match your search." : typeFilter ? "No saved calculations found for this calculator type." : "No saved calculations yet."}</p><a href="/" class="inline-block mt-3 text-sm text-primary hover:underline">Run a calculator and save the result →</a></div>` : renderTemplate`<div class="space-y-3">${calculations.results.map((c) => {
		const inputs = JSON.parse(c.inputs || "[]");
		const inputItems = Array.isArray(inputs) ? inputs : Object.entries(inputs).map(([k, v]) => ({
			label: k,
			value: v
		}));
		return renderTemplate`<div class="bg-surface-card border border-border rounded-xl p-4 hover:border-primary/50 transition-colors"><div class="flex items-start justify-between gap-4"><a${addAttribute(`/workspace/calculations/${c.id}/`, "href")} class="min-w-0 flex-1 block"><div class="flex items-center gap-2"><h3 class="card-title truncate">${c.name || c.calculator_type}</h3><span class="text-xs bg-surface-elevated px-2 py-0.5 rounded text-text-muted shrink-0">${c.calculator_type}</span></div>${c.project_name && renderTemplate`<p class="text-xs text-text-muted mt-1">Project: ${c.project_name}</p>`}<div class="flex flex-wrap gap-x-4 gap-y-1 mt-2 text-xs text-text-muted">${inputItems.slice(0, 4).map((item) => renderTemplate`<span><span class="opacity-60">${item.label}:</span> ${String(item.value)}</span>`)}</div></a><div class="flex items-center gap-2 shrink-0"><span class="text-xs text-text-muted">${(/* @__PURE__ */ new Date(c.created_at + "Z")).toLocaleDateString()}</span><form method="POST" onsubmit="return confirm('Delete this calculation?')"><input type="hidden" name="id"${addAttribute(c.id, "value")}><button type="submit" class="p-1.5 text-text-muted hover:text-danger transition-colors" aria-label="Delete"><svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path></svg></button></form></div></div></div>`;
	})}</div>`}</div>` })}`;
}, "C:/Sheet Metal Calculator/src/pages/workspace/calculations/index.astro", void 0);
var $$file = "C:/Sheet Metal Calculator/src/pages/workspace/calculations/index.astro";
var $$url = "/workspace/calculations/";
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/calculations/index@_@astro
var page = () => calculations_exports;
//#endregion
export { page };
