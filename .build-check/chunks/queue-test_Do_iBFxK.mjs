globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { d as renderTemplate, g as renderHead, w as createAstro } from "./server_fpG5QRiL.mjs";
import { t as createComponent } from "./compiler_CVfhnrbZ.mjs";
import { env } from "cloudflare:workers";
//#region src/pages/workspace/queue-test.astro
var queue_test_exports = /* @__PURE__ */ __exportAll({
	default: () => $$QueueTest,
	file: () => $$file,
	prerender: () => false,
	url: () => $$url
});
createAstro("https://mfgcal.com");
var $$QueueTest = createComponent(async ($$result, $$props, $$slots) => {
	const Astro = $$result.createAstro($$props, $$slots);
	Astro.self = $$QueueTest;
	const user = Astro.locals.user;
	const db = env.DB;
	let error = "";
	let data = [];
	try {
		if (user && db) data = (await db.prepare(`SELECT status, COUNT(*) as cnt FROM rfqs WHERE company_id = ? AND status NOT IN ('won','lost') GROUP BY status ORDER BY cnt DESC`).bind(user.company_id).all()).results || [];
		else error = "No user or DB";
	} catch (e) {
		error = e.message;
	}
	return renderTemplate`<html><head><title>Queue Test</title>${renderHead($$result)}</head><body style="background:#111;color:#eee;font-family:sans-serif;padding:40px"><h1>Queue Debug</h1><p>User: ${user?.email || "none"}</p><p>Company: ${user?.company_id || "none"}</p><p>Error: ${error || "none"}</p><h2>Data (${data.length} rows)</h2><ul>${data.map((d) => renderTemplate`<li>${d.status}: ${d.cnt}</li>`)}</ul></body></html>`;
}, "C:/Sheet Metal Calculator/src/pages/workspace/queue-test.astro", void 0);
var $$file = "C:/Sheet Metal Calculator/src/pages/workspace/queue-test.astro";
var $$url = "/workspace/queue-test/";
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/queue-test@_@astro
var page = () => queue_test_exports;
//#endregion
export { page };
