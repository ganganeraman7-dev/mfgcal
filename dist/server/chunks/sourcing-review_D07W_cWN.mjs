globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { t as createDepartmentHandlers } from "./department-handler_CxlOzJUu.mjs";
//#region src/pages/workspace/rfqs/[id]/documents/sourcing-review.ts
/**
* Sourcing Review Documents — Backward-Compatible Wrapper
* ────────────────────────────────────────────────────────
* This file preserves the existing URL route:
*   /workspace/rfqs/[id]/documents/sourcing-review
*
* It delegates all logic to the generic department handler by injecting
* 'sourcing-review' as the department slug.
*
* DO NOT add logic here. All document handling lives in
* src/lib/documents/department-handler.ts
*
* This wrapper exists solely for Astro static route priority (static > [param]).
*/
var sourcing_review_exports = /* @__PURE__ */ __exportAll({
	DELETE: () => DELETE,
	GET: () => GET,
	POST: () => POST,
	PUT: () => PUT,
	prerender: () => false
});
var { GET, POST, PUT, DELETE } = createDepartmentHandlers("sourcing-review");
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/rfqs/[id]/documents/sourcing-review@_@ts
var page = () => sourcing_review_exports;
//#endregion
export { page };
