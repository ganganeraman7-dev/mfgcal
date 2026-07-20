globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { s as createStageHandlers, t as DEPARTMENT_HANDOFF_CONFIG } from "./stage-configs_IYN2JcrN.mjs";
//#region src/pages/workspace/rfqs/[id]/documents/department-handoff.ts
/**
* Department Handoff Documents — Backward-Compatible Wrapper
* ──────────────────────────────────────────────────────────
* This file preserves the existing URL route:
*   /workspace/rfqs/[id]/documents/department-handoff
*
* It delegates all logic to the generic stage document handler.
*
* DO NOT add logic here. All document handling lives in
* src/lib/documents/stage-document-handler.ts with configuration in
* src/lib/documents/stage-configs/department-handoff.config.ts
*/
var department_handoff_exports = /* @__PURE__ */ __exportAll({
	DELETE: () => DELETE,
	GET: () => GET,
	POST: () => POST,
	PUT: () => PUT,
	prerender: () => false
});
var { GET, POST, PUT, DELETE } = createStageHandlers(DEPARTMENT_HANDOFF_CONFIG);
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/rfqs/[id]/documents/department-handoff@_@ts
var page = () => department_handoff_exports;
//#endregion
export { page };
