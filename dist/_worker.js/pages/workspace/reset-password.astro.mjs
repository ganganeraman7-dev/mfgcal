globalThis.process ??= {}; globalThis.process.env ??= {};
import { c as createAstro, a as createComponent, r as renderTemplate, f as renderComponent, F as Fragment, e as renderHead } from '../../chunks/astro/server_CKlUuTrP.mjs';
/* empty css                                  */
import { r as resetPassword } from '../../chunks/auth_qT9GAn18.mjs';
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
  const db = Astro2.locals.runtime.env.DB;
  const token = Astro2.url.searchParams.get("token") || "";
  let error = "";
  let success = false;
  if (!token) return Astro2.redirect("/workspace/login");
  if (Astro2.request.method === "POST") {
    const form = await Astro2.request.formData();
    const password = form.get("password")?.toString() || "";
    if (password.length < 8) {
      error = "Password must be at least 8 characters.";
    } else {
      const ok = await resetPassword(db, token, password);
      if (ok) {
        success = true;
      } else {
        error = "Invalid or expired reset link.";
      }
    }
  }
  return renderTemplate(_a || (_a = __template([`<html lang="en"> <head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><script>
      (function() { if (localStorage.getItem('theme') === 'light') document.documentElement.classList.add('light'); })();
    <\/script><link rel="preload" href="/fonts/inter-latin-wght-normal.woff2" as="font" type="font/woff2" crossorigin><title>Reset Password \u2014 MfgCal Workspace</title><meta name="robots" content="noindex, nofollow"><link rel="icon" type="image/png" href="/favicon-96x96.png" sizes="96x96">`, '</head> <body class="bg-surface text-text font-sans antialiased min-h-screen flex items-center justify-center p-4"> <div class="w-full max-w-sm"> <div class="text-center mb-8"> <a href="/" class="text-2xl font-semibold tracking-tight">MfgCal</a> <p class="text-text-muted text-sm mt-1">Set a new password</p> </div> <div class="bg-surface-card border border-border rounded-xl p-6"> ', " </div> </div> </body></html>"])), renderHead(), success ? renderTemplate`<div class="text-center"> <div class="w-12 h-12 bg-success/10 rounded-full flex items-center justify-center mx-auto mb-3"> <svg class="w-6 h-6 text-success" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M5 13l4 4L19 7"></path></svg> </div> <p class="text-sm">Password reset successfully!</p> <a href="/workspace/login" class="inline-block mt-4 text-sm text-primary hover:underline">Sign in with new password</a> </div>` : renderTemplate`${renderComponent($$result, "Fragment", Fragment, {}, { "default": async ($$result2) => renderTemplate`${error && renderTemplate`<div class="mb-4 p-3 bg-danger/10 border border-danger/30 rounded-lg text-sm text-danger">${error}</div>`}<form method="POST" class="space-y-4"> <div> <label for="password" class="block text-sm font-medium mb-1.5">New Password</label> <input type="password" id="password" name="password" required minlength="8" autocomplete="new-password" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors" placeholder="Min. 8 characters"> </div> <button type="submit" class="w-full py-2.5 bg-primary hover:bg-primary-hover text-white rounded-lg text-sm font-medium transition-colors">Reset Password</button> </form> ` })}`);
}, "C:/Sheet Metal Calculator/src/pages/workspace/reset-password/index.astro", void 0);

const $$file = "C:/Sheet Metal Calculator/src/pages/workspace/reset-password/index.astro";
const $$url = "/workspace/reset-password/";

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  default: $$Index,
  file: $$file,
  prerender,
  url: $$url
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
