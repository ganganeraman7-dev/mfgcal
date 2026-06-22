globalThis.process ??= {}; globalThis.process.env ??= {};
import { c as createAstro, a as createComponent, r as renderTemplate, g as renderHead } from '../../../chunks/astro/server_BaikB3hC.mjs';
import { createSession, getSessionCookie } from '../../../chunks/auth_DRj2xFr9.mjs';
import { g as getSupabaseClient } from '../../../chunks/supabase_C1P8I351.mjs';
export { renderers } from '../../../renderers.mjs';

var __freeze = Object.freeze;
var __defProp = Object.defineProperty;
var __template = (cooked, raw) => __freeze(__defProp(cooked, "raw", { value: __freeze(cooked.slice()) }));
var _a;
const $$Astro = createAstro("https://mfgcal.com");
const prerender = false;
const $$Callback = createComponent(async ($$result, $$props, $$slots) => {
  const Astro2 = $$result.createAstro($$Astro, $$props, $$slots);
  Astro2.self = $$Callback;
  if (Astro2.request.method === "POST") {
    const { access_token } = await Astro2.request.json();
    if (!access_token) return new Response("Missing token", { status: 400 });
    const env = Astro2.locals.runtime.env;
    const supabase = getSupabaseClient(env);
    const { data: { user }, error } = await supabase.auth.getUser(access_token);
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
    const session = await createSession(db, localUser.id, Astro2.request);
    return new Response(JSON.stringify({ ok: true }), {
      headers: { "Set-Cookie": getSessionCookie(session.id), "Content-Type": "application/json" }
    });
  }
  return renderTemplate(_a || (_a = __template(["<html><head><title>Signing in...</title>", "</head> <body> <p>Signing in...</p> <script>\n  const hash = window.location.hash.substring(1);\n  const params = new URLSearchParams(hash);\n  const access_token = params.get('access_token');\n  if (access_token) {\n    fetch('/workspace/auth/callback', {\n      method: 'POST',\n      headers: { 'Content-Type': 'application/json' },\n      body: JSON.stringify({ access_token })\n    }).then(r => { if (r.ok) window.location.href = '/workspace'; else window.location.href = '/workspace/login'; });\n  } else {\n    window.location.href = '/workspace/login';\n  }\n<\/script> </body></html>"])), renderHead());
}, "C:/Sheet Metal Calculator/src/pages/workspace/auth/callback.astro", void 0);

const $$file = "C:/Sheet Metal Calculator/src/pages/workspace/auth/callback.astro";
const $$url = "/workspace/auth/callback/";

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  default: $$Callback,
  file: $$file,
  prerender,
  url: $$url
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
