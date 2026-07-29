globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { d as renderTemplate, h as maybeRenderHead, i as renderComponent, w as createAstro } from "./server_fpG5QRiL.mjs";
import { t as createComponent } from "./compiler_CVfhnrbZ.mjs";
import { t as $$WorkspaceLayout } from "./WorkspaceLayout_P4n7uLxt.mjs";
import { env } from "cloudflare:workers";
//#region src/pages/workspace/calculations/[id]/index.astro
var _id__exports = /* @__PURE__ */ __exportAll({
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
	const { id } = Astro.params;
	const calc = await db.prepare("SELECT sc.*, p.project_name as project_name FROM saved_calculations sc LEFT JOIN projects p ON sc.project_id = p.id WHERE sc.id = ? AND sc.user_id = ?").bind(id, user.id).first();
	if (!calc) return Astro.redirect("/workspace/calculations/");
	const inputs = JSON.parse(calc.inputs || "[]");
	const results = JSON.parse(calc.results || "[]");
	const inputItems = Array.isArray(inputs) ? inputs : Object.entries(inputs).map(([k, v]) => ({
		label: k,
		value: v
	}));
	const resultItems = Array.isArray(results) ? results : Object.entries(results).map(([k, v]) => ({
		label: k,
		value: v
	}));
	return renderTemplate`${renderComponent($$result, "WorkspaceLayout", $$WorkspaceLayout, {
		"title": calc.name || calc.calculator_type,
		"user": user
	}, { "default": ($$result) => renderTemplate`${maybeRenderHead($$result)}<div class="space-y-6 max-w-3xl"><div class="flex items-center gap-3"><a href="/workspace/calculations/" class="p-1.5 text-text-muted hover:text-text transition-colors"><svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M15 19l-7-7 7-7"></path></svg></a><div><h1 class="heading-1-workspace">${calc.name || calc.calculator_type}</h1><p class="text-text-muted text-sm mt-0.5"><span class="bg-surface-elevated px-2 py-0.5 rounded text-xs">${calc.calculator_type}</span><span class="ml-2">${(/* @__PURE__ */ new Date(calc.created_at + "Z")).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}</span>${calc.project_name && renderTemplate`<span class="ml-2">• Project: ${calc.project_name}</span>`}</p></div></div><!-- Inputs --><div class="bg-surface-card border border-border rounded-xl p-5"><h2 class="heading-3-label mb-3">Input Values</h2><div class="grid grid-cols-1 sm:grid-cols-2 gap-3">${inputItems.map((item) => renderTemplate`<div class="flex justify-between items-center py-2 px-3 bg-surface-elevated rounded-lg"><span class="text-sm text-text-muted">${item.label}</span><span class="text-sm font-medium">${item.value}</span></div>`)}</div></div><!-- Results --><div class="bg-surface-card border border-border rounded-xl p-5"><h2 class="heading-3-label mb-3">Results</h2><div class="grid grid-cols-1 sm:grid-cols-2 gap-3">${resultItems.map((item) => renderTemplate`<div class="flex justify-between items-center py-2 px-3 bg-surface-elevated rounded-lg"><span class="text-sm text-text-muted">${item.label}</span><span class="text-sm font-medium text-primary">${item.value}</span></div>`)}</div></div></div>` })}`;
}, "C:/Sheet Metal Calculator/src/pages/workspace/calculations/[id]/index.astro", void 0);
var $$file = "C:/Sheet Metal Calculator/src/pages/workspace/calculations/[id]/index.astro";
var $$url = "/workspace/calculations/[id]/";
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/calculations/[id]/index@_@astro
var page = () => _id__exports;
//#endregion
export { page };
