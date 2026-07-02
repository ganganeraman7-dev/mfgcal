globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { N as createAstro, P as createComponent } from "./render_DgW7WSxU.mjs";
import "./compiler_-hQVi-IC.mjs";
//#region src/pages/workspace/settings/customer-team-mapping.astro
var customer_team_mapping_exports = /* @__PURE__ */ __exportAll({
	default: () => $$CustomerTeamMapping,
	file: () => $$file,
	prerender: () => false,
	url: () => $$url
});
createAstro("https://mfgcal.com");
var $$CustomerTeamMapping = createComponent(($$result, $$props, $$slots) => {
	const Astro = $$result.createAstro($$props, $$slots);
	Astro.self = $$CustomerTeamMapping;
	const qs = Astro.url.search || "";
	return Astro.redirect(`/workspace/settings/project-team-mapping/${qs}`, 301);
}, "C:/Sheet Metal Calculator/src/pages/workspace/settings/customer-team-mapping.astro", void 0);
var $$file = "C:/Sheet Metal Calculator/src/pages/workspace/settings/customer-team-mapping.astro";
var $$url = "/workspace/settings/customer-team-mapping/";
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/settings/customer-team-mapping@_@astro
var page = () => customer_team_mapping_exports;
//#endregion
export { page };
