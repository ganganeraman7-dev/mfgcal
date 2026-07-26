globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { t as getSupabaseClient } from "./supabase_CLPWnl5c.mjs";
//#region src/pages/workspace/auth/google.ts
var google_exports = /* @__PURE__ */ __exportAll({
	GET: () => GET,
	prerender: () => false
});
var GET = async ({ url }) => {
	try {
		const { env } = await import("cloudflare:workers");
		const supabase = getSupabaseClient(env);
		const redirectTo = `${url.origin}/workspace/auth/callback/`;
		const { data, error } = await supabase.auth.signInWithOAuth({
			provider: "google",
			options: {
				redirectTo,
				scopes: "openid email profile"
			}
		});
		if (error || !data.url) return new Response(JSON.stringify({ error: error?.message || "No URL" }), { status: 500 });
		return Response.redirect(data.url, 302);
	} catch (e) {
		return new Response(JSON.stringify({ error: e.message }), { status: 500 });
	}
};
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/auth/google@_@ts
var page = () => google_exports;
//#endregion
export { page };
