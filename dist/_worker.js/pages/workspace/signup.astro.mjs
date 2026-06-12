globalThis.process ??= {}; globalThis.process.env ??= {};
import { c as createAstro, a as createComponent, r as renderTemplate, e as renderHead } from '../../chunks/astro/server_CKlUuTrP.mjs';
/* empty css                                  */
import { h as createUser, b as createSession, d as getSessionCookie } from '../../chunks/auth_WYlVFFci.mjs';
export { renderers } from '../../renderers.mjs';

var __freeze = Object.freeze;
var __defProp = Object.defineProperty;
var __template = (cooked, raw) => __freeze(__defProp(cooked, "raw", { value: __freeze(cooked.slice()) }));
var _a;
const $$Astro = createAstro("https://mfgcal.com");
const prerender = false;
const $$Index = createComponent(async ($$result, $$props, $$slots) => {
  const Astro2 = $$result.createAstro($$Astro, $$props, $$slots);
  Astro2.self = $$Index;
  let error = "";
  const db = Astro2.locals.runtime?.env?.DB;
  if (!db) {
    error = "Database not available. Make sure wrangler D1 is configured.";
  }
  if (Astro2.request.method === "POST" && db) {
    const form = await Astro2.request.formData();
    const name = form.get("name")?.toString().trim() || "";
    const email = form.get("email")?.toString().trim() || "";
    const password = form.get("password")?.toString() || "";
    const company = form.get("company")?.toString().trim() || "";
    if (!name || !email || !password) {
      error = "Please fill in all required fields.";
    } else if (password.length < 8) {
      error = "Password must be at least 8 characters.";
    } else {
      try {
        const user = await createUser(db, email, password, name, company);
        const session = await createSession(db, user.id);
        return new Response(null, {
          status: 302,
          headers: { Location: "/workspace", "Set-Cookie": getSessionCookie(session.id) }
        });
      } catch (e) {
        error = e.message?.includes("UNIQUE") ? "An account with this email already exists." : `Error: ${e.message || e}`;
      }
    }
  }
  return renderTemplate(_a || (_a = __template([`<html lang="en"> <head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><script>
      (function() { if (localStorage.getItem('theme') === 'light') document.documentElement.classList.add('light'); })();
    <\/script><link rel="preload" href="/fonts/inter-latin-wght-normal.woff2" as="font" type="font/woff2" crossorigin><title>Sign Up \u2014 MfgCal Workspace</title><meta name="robots" content="noindex, nofollow"><link rel="icon" type="image/png" href="/favicon-96x96.png" sizes="96x96">`, '</head> <body class="bg-surface text-text font-sans antialiased min-h-screen flex items-center justify-center p-4"> <div class="w-full max-w-sm"> <div class="text-center mb-8"> <a href="/" class="text-2xl font-semibold tracking-tight">MfgCal</a> <p class="text-text-muted text-sm mt-1">Create your workspace account</p> </div> <div class="bg-surface-card border border-border rounded-xl p-6"> ', ' <form method="POST" class="space-y-4"> <div> <label for="name" class="block text-sm font-medium mb-1.5">Full Name *</label> <input type="text" id="name" name="name" required autocomplete="name" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors" placeholder="John Doe"> </div> <div> <label for="email" class="block text-sm font-medium mb-1.5">Email *</label> <input type="email" id="email" name="email" required autocomplete="email" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors" placeholder="you@company.com"> </div> <div> <label for="company" class="block text-sm font-medium mb-1.5">Company</label> <input type="text" id="company" name="company" autocomplete="organization" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors" placeholder="Acme Manufacturing"> </div> <div> <label for="password" class="block text-sm font-medium mb-1.5">Password *</label> <input type="password" id="password" name="password" required minlength="8" autocomplete="new-password" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors" placeholder="Min. 8 characters"> </div> <button type="submit" class="w-full py-2.5 bg-primary hover:bg-primary-hover text-white rounded-lg text-sm font-medium transition-colors">Create Account</button> </form> <p class="mt-4 text-center text-xs text-text-muted">\nAlready have an account? <a href="/workspace/login" class="text-primary hover:underline">Sign in</a> </p> </div> <p class="text-center text-xs text-text-muted mt-6"> <a href="/" class="hover:text-primary transition-colors">\u2190 Back to MfgCal</a> </p> </div> </body></html>'])), renderHead(), error && renderTemplate`<div class="mb-4 p-3 bg-danger/10 border border-danger/30 rounded-lg text-sm text-danger">${error}</div>`);
}, "C:/Sheet Metal Calculator/src/pages/workspace/signup/index.astro", void 0);

const $$file = "C:/Sheet Metal Calculator/src/pages/workspace/signup/index.astro";
const $$url = "/workspace/signup/";

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  default: $$Index,
  file: $$file,
  prerender,
  url: $$url
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
