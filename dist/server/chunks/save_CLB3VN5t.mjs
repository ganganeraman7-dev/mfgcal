globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { w as createAstro } from "./server_fpG5QRiL.mjs";
import { t as createComponent } from "./compiler_CVfhnrbZ.mjs";
import { d as getSessionIdFromCookie, g as validateSession } from "./auth_734dXayg.mjs";
import { env } from "cloudflare:workers";
//#region src/pages/workspace/calculations/api/save.astro
var save_exports = /* @__PURE__ */ __exportAll({
	default: () => $$Save,
	file: () => $$file,
	prerender: () => false,
	url: () => $$url
});
createAstro("https://mfgcal.com");
var $$Save = createComponent(async ($$result, $$props, $$slots) => {
	const Astro = $$result.createAstro($$props, $$slots);
	Astro.self = $$Save;
	if (Astro.request.method !== "POST") return new Response(JSON.stringify({ error: "Method not allowed" }), {
		status: 405,
		headers: { "Content-Type": "application/json" }
	});
	const db = env.DB;
	const sessionId = getSessionIdFromCookie(Astro.request.headers.get("cookie"));
	if (!sessionId) return new Response(JSON.stringify({
		error: "Not authenticated",
		redirect: "/workspace/login"
	}), {
		status: 401,
		headers: { "Content-Type": "application/json" }
	});
	const result = await validateSession(db, sessionId);
	if (!result) return new Response(JSON.stringify({
		error: "Not authenticated",
		redirect: "/workspace/login"
	}), {
		status: 401,
		headers: { "Content-Type": "application/json" }
	});
	const { calculator_type, inputs, results, name, project_id } = await Astro.request.json();
	if (!calculator_type || !inputs || !results) return new Response(JSON.stringify({ error: "Missing required fields" }), {
		status: 400,
		headers: { "Content-Type": "application/json" }
	});
	const id = crypto.randomUUID();
	const validProjectId = project_id ? (await db.prepare("SELECT id FROM projects WHERE id = ? AND user_id = ?").bind(project_id, result.user.id).first())?.id || null : null;
	await db.prepare("INSERT INTO saved_calculations (id, user_id, project_id, calculator_type, inputs, results, name) VALUES (?, ?, ?, ?, ?, ?, ?)").bind(id, result.user.id, validProjectId, calculator_type, JSON.stringify(inputs), JSON.stringify(results), name || null).run();
	await db.prepare("INSERT INTO activity (id, user_id, type, entity_type, entity_id, description) VALUES (?, ?, 'saved', 'calculation', ?, ?)").bind(crypto.randomUUID(), result.user.id, id, `Saved ${calculator_type} calculation`).run();
	return new Response(JSON.stringify({
		success: true,
		id
	}), {
		status: 200,
		headers: { "Content-Type": "application/json" }
	});
}, "C:/Sheet Metal Calculator/src/pages/workspace/calculations/api/save.astro", void 0);
var $$file = "C:/Sheet Metal Calculator/src/pages/workspace/calculations/api/save.astro";
var $$url = "/workspace/calculations/api/save/";
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/calculations/api/save@_@astro
var page = () => save_exports;
//#endregion
export { page };
