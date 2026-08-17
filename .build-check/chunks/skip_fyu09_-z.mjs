globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { env } from "cloudflare:workers";
//#region src/pages/workspace/onboarding/skip.ts
var skip_exports = /* @__PURE__ */ __exportAll({
	POST: () => POST,
	prerender: () => false
});
var POST = async ({ locals }) => {
	const user = locals.user;
	const db = env.DB;
	if (!user) return new Response("", { status: 401 });
	await db.prepare("UPDATE users SET onboarding_completed = 1 WHERE id = ?").bind(user.id).run();
	return new Response(JSON.stringify({ ok: true }), { headers: { "Content-Type": "application/json" } });
};
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/onboarding/skip@_@ts
var page = () => skip_exports;
//#endregion
export { page };
