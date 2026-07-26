globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { n as createStageHandlers } from "./stage-configs_ClP74aQm.mjs";
//#region src/lib/documents/stage-configs/pd-consolidation.config.ts
var PD_CONSOLIDATION_CONFIG = {
	slug: "pd-consolidation",
	source_type: "pd_consolidation",
	dept_code: "PD",
	storage_folder: "pd-consolidation",
	display_name: "PD Consolidation",
	category: "pd_consolidation",
	write_access: ["product_development"],
	allowed_statuses: ["consolidation"],
	allowed_screen_keys: ["consolidation"],
	lock_mode: "field"
};
//#endregion
//#region src/pages/workspace/rfqs/[id]/documents/pd-consolidation.ts
/**
* PD Consolidation Documents — Backward-Compatible Wrapper
* ─────────────────────────────────────────────────────────
* This file preserves the existing URL route:
*   /workspace/rfqs/[id]/documents/pd-consolidation
*
* It delegates all logic to the generic stage document handler.
*
* DO NOT add logic here. All document handling lives in
* src/lib/documents/stage-document-handler.ts with configuration in
* src/lib/documents/stage-configs/pd-consolidation.config.ts
*/
var pd_consolidation_exports = /* @__PURE__ */ __exportAll({
	DELETE: () => DELETE,
	GET: () => GET,
	POST: () => POST,
	PUT: () => PUT,
	prerender: () => false
});
var { GET, POST, PUT, DELETE } = createStageHandlers(PD_CONSOLIDATION_CONFIG);
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/rfqs/[id]/documents/pd-consolidation@_@ts
var page = () => pd_consolidation_exports;
//#endregion
export { page };
