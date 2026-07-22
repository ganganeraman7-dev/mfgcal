globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { n as QUOTE_SUBMITTED_CONFIG, s as createStageHandlers } from "./stage-configs_Lw7NJpwi.mjs";
//#region src/pages/workspace/rfqs/[id]/documents/quote-submitted.ts
/**
* Quote Submitted Documents — Backward-Compatible Wrapper
* ────────────────────────────────────────────────────────
* This file preserves the existing URL route:
*   /workspace/rfqs/[id]/documents/quote-submitted
*
* It delegates all logic to the generic stage document handler.
* Note: Only GET and POST are supported (no PUT/DELETE — documents are immutable).
*
* DO NOT add logic here. All document handling lives in
* src/lib/documents/stage-document-handler.ts with configuration in
* src/lib/documents/stage-configs/quote-submitted.config.ts
*/
var quote_submitted_exports = /* @__PURE__ */ __exportAll({
	GET: () => GET,
	POST: () => POST,
	prerender: () => false
});
var { GET, POST } = createStageHandlers(QUOTE_SUBMITTED_CONFIG);
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/rfqs/[id]/documents/quote-submitted@_@ts
var page = () => quote_submitted_exports;
//#endregion
export { page };
