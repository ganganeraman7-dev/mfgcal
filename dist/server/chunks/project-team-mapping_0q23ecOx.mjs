globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { w as createAstro } from "./server_fpG5QRiL.mjs";
import { t as createComponent } from "./compiler_CVfhnrbZ.mjs";
//#region src/pages/workspace/settings/project-team-mapping.astro
var project_team_mapping_exports = /* @__PURE__ */ __exportAll({
	default: () => $$ProjectTeamMapping,
	file: () => $$file,
	prerender: () => false,
	url: () => $$url
});
createAstro("https://mfgcal.com");
var $$ProjectTeamMapping = createComponent(($$result, $$props, $$slots) => {
	const Astro = $$result.createAstro($$props, $$slots);
	Astro.self = $$ProjectTeamMapping;
	return Astro.redirect("/workspace/projects/");
}, "C:/Sheet Metal Calculator/src/pages/workspace/settings/project-team-mapping.astro", void 0);
var $$file = "C:/Sheet Metal Calculator/src/pages/workspace/settings/project-team-mapping.astro";
var $$url = "/workspace/settings/project-team-mapping/";
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/settings/project-team-mapping@_@astro
var page = () => project_team_mapping_exports;
//#endregion
export { page };
