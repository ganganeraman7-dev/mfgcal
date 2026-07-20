globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { o as CUSTOMER_PRICING_CONFIG, s as createStageHandlers } from "./stage-configs_IYN2JcrN.mjs";
//#region src/pages/workspace/rfqs/[id]/documents/customer-pricing.ts
/**
* Customer Pricing Documents — Backward-Compatible Wrapper
* ─────────────────────────────────────────────────────────
* This file preserves the existing URL route:
*   /workspace/rfqs/[id]/documents/customer-pricing
*
* It delegates all logic to the generic stage document handler.
*
* DO NOT add logic here. All document handling lives in
* src/lib/documents/stage-document-handler.ts with configuration in
* src/lib/documents/stage-configs/customer-pricing.config.ts
*/
var customer_pricing_exports = /* @__PURE__ */ __exportAll({
	DELETE: () => DELETE,
	GET: () => GET,
	POST: () => POST,
	PUT: () => PUT,
	prerender: () => false
});
var { GET, POST, PUT, DELETE } = createStageHandlers(CUSTOMER_PRICING_CONFIG);
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/rfqs/[id]/documents/customer-pricing@_@ts
var page = () => customer_pricing_exports;
//#endregion
export { page };
