globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { w as createAstro } from "./server_fpG5QRiL.mjs";
import { t as createComponent } from "./compiler_CVfhnrbZ.mjs";
import { c as deleteSession, d as getSessionIdFromCookie, g as validateSession, r as clearSessionCookie } from "./auth_734dXayg.mjs";
import { n as getClientIp, r as logAudit } from "./audit_BpYC0cKo.mjs";
import { env } from "cloudflare:workers";
//#region src/pages/workspace/logout/index.astro
var logout_exports = /* @__PURE__ */ __exportAll({
	default: () => $$Index,
	file: () => $$file,
	prerender: () => false,
	url: () => $$url
});
createAstro("https://mfgcal.com");
var $$Index = createComponent(async ($$result, $$props, $$slots) => {
	const Astro = $$result.createAstro($$props, $$slots);
	Astro.self = $$Index;
	const db = env.DB;
	const sessionId = getSessionIdFromCookie(Astro.request.headers.get("cookie"));
	if (sessionId) {
		const result = await validateSession(db, sessionId);
		if (result) await logAudit(db, {
			userId: result.user.id,
			userEmail: result.user.email,
			action: "auth.logout",
			entityType: "auth",
			ipAddress: getClientIp(Astro.request)
		});
		await deleteSession(db, sessionId);
	}
	return new Response(null, {
		status: 302,
		headers: {
			Location: "/workspace/login",
			"Set-Cookie": clearSessionCookie()
		}
	});
}, "C:/Sheet Metal Calculator/src/pages/workspace/logout/index.astro", void 0);
var $$file = "C:/Sheet Metal Calculator/src/pages/workspace/logout/index.astro";
var $$url = "/workspace/logout/";
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/logout/index@_@astro
var page = () => logout_exports;
//#endregion
export { page };
