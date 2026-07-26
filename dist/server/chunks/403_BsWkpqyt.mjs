globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { d as renderTemplate, h as maybeRenderHead, i as renderComponent, w as createAstro } from "./server_fpG5QRiL.mjs";
import { t as createComponent } from "./compiler_CVfhnrbZ.mjs";
import { t as $$WorkspaceLayout } from "./WorkspaceLayout_CyPCMqYm.mjs";
//#region src/pages/workspace/403.astro
var _403_exports = /* @__PURE__ */ __exportAll({
	default: () => $$403,
	file: () => $$file,
	prerender: () => false,
	url: () => $$url
});
createAstro("https://mfgcal.com");
var $$403 = createComponent(($$result, $$props, $$slots) => {
	const Astro = $$result.createAstro($$props, $$slots);
	Astro.self = $$403;
	const user = Astro.locals.user;
	return renderTemplate`${user ? renderTemplate`${renderComponent($$result, "WorkspaceLayout", $$WorkspaceLayout, {
		"title": "Access Denied",
		"user": user
	}, { "default": ($$result) => renderTemplate`${maybeRenderHead($$result)}<div class="flex flex-col items-center justify-center min-h-[50vh] text-center"><p class="text-7xl font-bold text-warning mb-4">403</p><h1 class="text-xl font-semibold mb-2">Access Denied</h1><p class="text-text-muted text-sm mb-6">Your role (<span class="font-medium">${user.role}</span>) does not have permission to access this resource.</p><a href="/workspace" class="px-5 py-2.5 bg-primary hover:bg-primary-hover text-white text-sm font-medium rounded-lg transition-colors">Back to Dashboard</a></div>` })}` : renderTemplate`<meta http-equiv="refresh" content="0;url=/workspace/login">`}`;
}, "C:/Sheet Metal Calculator/src/pages/workspace/403.astro", void 0);
var $$file = "C:/Sheet Metal Calculator/src/pages/workspace/403.astro";
var $$url = "/workspace/403/";
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/403@_@astro
var page = () => _403_exports;
//#endregion
export { page };
