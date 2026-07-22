globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { r as QUOTE_READY_CONFIG, s as createStageHandlers } from "./stage-configs_Lw7NJpwi.mjs";
//#region src/pages/workspace/rfqs/[id]/documents/quote-ready.ts
/**
* Quote Ready Documents — Backward-Compatible Wrapper
* ────────────────────────────────────────────────────
* This file preserves the existing URL route:
*   /workspace/rfqs/[id]/documents/quote-ready
*
* It delegates all logic to the generic stage document handler.
*
* DO NOT add logic here. All document handling lives in
* src/lib/documents/stage-document-handler.ts with configuration in
* src/lib/documents/stage-configs/quote-ready.config.ts
*/
var quote_ready_exports = /* @__PURE__ */ __exportAll({
	DELETE: () => DELETE,
	GET: () => GET,
	POST: () => POST,
	PUT: () => PUT,
	prerender: () => false
});
var { GET, POST, PUT, DELETE } = createStageHandlers(QUOTE_READY_CONFIG);
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/rfqs/[id]/documents/quote-ready@_@ts
var page = () => quote_ready_exports;
//#endregion
export { page };
