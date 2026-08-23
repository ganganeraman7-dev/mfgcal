globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { n as createStageHandlers, t as MANAGEMENT_REVIEW_CONFIG } from "./stage-configs_DO4po5-P.mjs";
//#region src/pages/workspace/rfqs/[id]/documents/management-review.ts
/**
* Management Review Documents — Backward-Compatible Wrapper
* ──────────────────────────────────────────────────────────
* This file preserves the existing URL route:
*   /workspace/rfqs/[id]/documents/management-review
*
* It delegates all logic to the generic stage document handler.
*
* DO NOT add logic here. All document handling lives in
* src/lib/documents/stage-document-handler.ts with configuration in
* src/lib/documents/stage-configs/management-review.config.ts
*/
var management_review_exports = /* @__PURE__ */ __exportAll({
	DELETE: () => DELETE,
	GET: () => GET,
	POST: () => POST,
	PUT: () => PUT,
	prerender: () => false
});
var { GET, POST, PUT, DELETE } = createStageHandlers(MANAGEMENT_REVIEW_CONFIG);
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/rfqs/[id]/documents/management-review@_@ts
var page = () => management_review_exports;
//#endregion
export { page };
