globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { t as createDepartmentHandlers } from "./department-handler_Ct7J2x3f.mjs";
//#region src/pages/workspace/rfqs/[id]/documents/tool-eng-review.ts
/**
* Tool Engineering Review Documents — Backward-Compatible Wrapper
* ───────────────────────────────────────────────────────────────
* This file preserves the existing URL route:
*   /workspace/rfqs/[id]/documents/tool-eng-review
*
* It delegates all logic to the generic department handler by injecting
* 'tool-eng-review' as the department slug.
*
* DO NOT add logic here. All document handling lives in
* src/lib/documents/department-handler.ts
*
* This wrapper exists solely for Astro static route priority (static > [param]).
*/
var tool_eng_review_exports = /* @__PURE__ */ __exportAll({
	DELETE: () => DELETE,
	GET: () => GET,
	POST: () => POST,
	PUT: () => PUT,
	prerender: () => false
});
var { GET, POST, PUT, DELETE } = createDepartmentHandlers("tool-eng-review");
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/rfqs/[id]/documents/tool-eng-review@_@ts
var page = () => tool_eng_review_exports;
//#endregion
export { page };
