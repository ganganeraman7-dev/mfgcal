globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { d as renderTemplate, g as renderHead, w as createAstro } from "./server_fpG5QRiL.mjs";
import { t as createComponent } from "./compiler_CVfhnrbZ.mjs";
import { o as createSession, u as getSessionCookie } from "./auth_734dXayg.mjs";
import { t as getSupabaseClient } from "./supabase_BJeSdSzT.mjs";
import { env } from "cloudflare:workers";
//#region src/pages/workspace/auth/callback.astro
var callback_exports = /* @__PURE__ */ __exportAll({
	default: () => $$Callback,
	file: () => $$file,
	prerender: () => false,
	url: () => $$url
});
createAstro("https://mfgcal.com");
var $$Callback = createComponent(async ($$result, $$props, $$slots) => {
	const Astro = $$result.createAstro($$props, $$slots);
	Astro.self = $$Callback;
	if (Astro.request.method === "POST") {
		const { access_token } = await Astro.request.json();
		if (!access_token) return new Response("Missing token", { status: 400 });
		const { data: { user }, error } = await getSupabaseClient(env).auth.getUser(access_token);
		if (error || !user) return new Response("Invalid token", { status: 401 });
		const db = env.DB;
		const email = user.email.toLowerCase();
		const name = user.user_metadata?.full_name || user.user_metadata?.name || email.split("@")[0];
		let localUser = await db.prepare("SELECT id FROM users WHERE email = ?").bind(email).first();
		if (!localUser) {
			const id = crypto.randomUUID().replace(/-/g, "").slice(0, 21);
			await db.prepare("INSERT INTO users (id, email, password_hash, name, company) VALUES (?, ?, ?, ?, ?)").bind(id, email, "", name, null).run();
			await db.prepare("INSERT INTO user_settings (user_id) VALUES (?)").bind(id).run();
			localUser = { id };
		}
		const session = await createSession(db, localUser.id, Astro.request);
		return new Response(JSON.stringify({ ok: true }), { headers: {
			"Set-Cookie": getSessionCookie(session.id),
			"Content-Type": "application/json"
		} });
	}
	return renderTemplate`<html><head><title>Signing in...</title>${renderHead($$result)}</head><body><p>Signing in...</p><script>
  const hash = window.location.hash.substring(1);
  const params = new URLSearchParams(hash);
  const access_token = params.get('access_token');
  if (access_token) {
    fetch('/workspace/auth/callback', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ access_token })
    }).then(r => { if (r.ok) window.location.href = '/workspace'; else window.location.href = '/workspace/login'; });
  } else {
    window.location.href = '/workspace/login';
  }
<\/script></body></html>`;
}, "C:/Sheet Metal Calculator/src/pages/workspace/auth/callback.astro", void 0);
var $$file = "C:/Sheet Metal Calculator/src/pages/workspace/auth/callback.astro";
var $$url = "/workspace/auth/callback/";
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/auth/callback@_@astro
var page = () => callback_exports;
//#endregion
export { page };
