globalThis.process ??= {}; globalThis.process.env ??= {};
import { c as createAstro, a as createComponent, f as renderComponent, r as renderTemplate, m as maybeRenderHead } from '../../../chunks/astro/server_CKlUuTrP.mjs';
import { $ as $$WorkspaceLayout } from '../../../chunks/WorkspaceLayout_DdyJAy94.mjs';
export { renderers } from '../../../renderers.mjs';

const $$Astro = createAstro("https://mfgcal.com");
const prerender = false;
const $$Index = createComponent(async ($$result, $$props, $$slots) => {
  const Astro2 = $$result.createAstro($$Astro, $$props, $$slots);
  Astro2.self = $$Index;
  const user = Astro2.locals.user;
  const db = Astro2.locals.runtime.env.DB;
  const { id } = Astro2.params;
  const calc = await db.prepare("SELECT sc.*, p.name as project_name FROM saved_calculations sc LEFT JOIN projects p ON sc.project_id = p.id WHERE sc.id = ? AND sc.user_id = ?").bind(id, user.id).first();
  if (!calc) return Astro2.redirect("/workspace/calculations");
  const inputs = JSON.parse(calc.inputs || "[]");
  const results = JSON.parse(calc.results || "[]");
  const inputItems = Array.isArray(inputs) ? inputs : Object.entries(inputs).map(([k, v]) => ({ label: k, value: v }));
  const resultItems = Array.isArray(results) ? results : Object.entries(results).map(([k, v]) => ({ label: k, value: v }));
  return renderTemplate`${renderComponent($$result, "WorkspaceLayout", $$WorkspaceLayout, { "title": calc.name || calc.calculator_type, "user": user }, { "default": async ($$result2) => renderTemplate` ${maybeRenderHead()}<div class="space-y-6 max-w-3xl"> <div class="flex items-center gap-3"> <a href="/workspace/calculations" class="p-1.5 text-text-muted hover:text-text transition-colors"> <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M15 19l-7-7 7-7"></path></svg> </a> <div> <h1 class="text-2xl font-semibold">${calc.name || calc.calculator_type}</h1> <p class="text-text-muted text-sm mt-0.5"> <span class="bg-surface-elevated px-2 py-0.5 rounded text-xs">${calc.calculator_type}</span> <span class="ml-2">${(/* @__PURE__ */ new Date(calc.created_at + "Z")).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}</span> ${calc.project_name && renderTemplate`<span class="ml-2">• Project: ${calc.project_name}</span>`} </p> </div> </div> <!-- Inputs --> <div class="bg-surface-card border border-border rounded-xl p-5"> <h2 class="text-sm font-medium text-text-muted uppercase tracking-wide mb-3">Input Values</h2> <div class="grid grid-cols-1 sm:grid-cols-2 gap-3"> ${inputItems.map((item) => renderTemplate`<div class="flex justify-between items-center py-2 px-3 bg-surface-elevated rounded-lg"> <span class="text-sm text-text-muted">${item.label}</span> <span class="text-sm font-medium">${item.value}</span> </div>`)} </div> </div> <!-- Results --> <div class="bg-surface-card border border-border rounded-xl p-5"> <h2 class="text-sm font-medium text-text-muted uppercase tracking-wide mb-3">Results</h2> <div class="grid grid-cols-1 sm:grid-cols-2 gap-3"> ${resultItems.map((item) => renderTemplate`<div class="flex justify-between items-center py-2 px-3 bg-surface-elevated rounded-lg"> <span class="text-sm text-text-muted">${item.label}</span> <span class="text-sm font-medium text-primary">${item.value}</span> </div>`)} </div> </div> </div> ` })}`;
}, "C:/Sheet Metal Calculator/src/pages/workspace/calculations/[id]/index.astro", void 0);

const $$file = "C:/Sheet Metal Calculator/src/pages/workspace/calculations/[id]/index.astro";
const $$url = "/workspace/calculations/[id]";

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  default: $$Index,
  file: $$file,
  prerender,
  url: $$url
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
