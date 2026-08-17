globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { t as createDepartmentHandlers } from "./department-handler_B0NEDi2B.mjs";
//#region src/pages/workspace/rfqs/[id]/documents/dept/[slug].ts
var _slug__exports = /* @__PURE__ */ __exportAll({
	DELETE: () => DELETE,
	GET: () => GET,
	POST: () => POST,
	PUT: () => PUT,
	prerender: () => false
});
var handler = (method) => {
	return async (context) => {
		const deptSlug = context.params.slug;
		if (!deptSlug) return new Response(JSON.stringify({ error: "Missing department slug parameter" }), {
			status: 400,
			headers: { "Content-Type": "application/json" }
		});
		return createDepartmentHandlers(deptSlug)[method](context);
	};
};
var GET = handler("GET");
var POST = handler("POST");
var PUT = handler("PUT");
var DELETE = handler("DELETE");
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/rfqs/[id]/documents/dept/[slug]@_@ts
var page = () => _slug__exports;
//#endregion
export { page };
