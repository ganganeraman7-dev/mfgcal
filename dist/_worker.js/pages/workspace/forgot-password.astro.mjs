globalThis.process ??= {}; globalThis.process.env ??= {};
import { c as createAstro, a as createComponent, r as renderTemplate, f as renderComponent, F as Fragment, e as renderHead } from '../../chunks/astro/server_mi8S-P_H.mjs';
/* empty css                                  */
import { b as createPasswordReset } from '../../chunks/auth_DfvmtaFw.mjs';
import { b as buildPasswordResetEmailHtml, s as sendEmail } from '../../chunks/email_C11lvzjh.mjs';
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
  let success = false;
  let error = "";
  const db = Astro2.locals.runtime.env.DB;
  const brevoKey = Astro2.locals.runtime.env.BREVO_API_KEY;
  if (Astro2.request.method === "POST") {
    const form = await Astro2.request.formData();
    const email = form.get("email")?.toString().trim() || "";
    if (!email) {
      error = "Please enter your email.";
    } else {
      const token = await createPasswordReset(db, email);
      if (token) {
        const resetUrl = new URL(`/workspace/reset-password?token=${token}`, Astro2.url.origin).toString();
        const html = buildPasswordResetEmailHtml(resetUrl);
        const result = await sendEmail(brevoKey, { to: email, subject: "Reset your MfgCal password", html });
        if (!result.success) {
          console.error("Password reset email failed:", result.error);
        }
      }
      success = true;
    }
  }
  return renderTemplate(_a || (_a = __template([`<html lang="en"> <head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><script>
      (function() { if (localStorage.getItem('theme') === 'light') document.documentElement.classList.add('light'); })();
    <\/script><link rel="preload" href="/fonts/inter-latin-wght-normal.woff2" as="font" type="font/woff2" crossorigin><title>Forgot Password \u2014 MfgCal Workspace</title><meta name="robots" content="noindex, nofollow"><link rel="icon" type="image/png" href="/favicon-96x96.png" sizes="96x96">`, '</head> <body class="bg-surface text-text font-sans antialiased min-h-screen flex items-center justify-center p-4"> <div class="w-full max-w-sm"> <div class="text-center mb-8"> <a href="/" class="text-2xl font-semibold tracking-tight">MfgCal</a> <p class="text-text-muted text-sm mt-1">Reset your password</p> </div> <div class="bg-surface-card border border-border rounded-xl p-6"> ', " </div> </div> </body></html>"])), renderHead(), success ? renderTemplate`<div class="text-center"> <div class="w-12 h-12 bg-success/10 rounded-full flex items-center justify-center mx-auto mb-3"> <svg class="w-6 h-6 text-success" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path d="M5 13l4 4L19 7"></path></svg> </div> <p class="text-sm">If an account exists with that email, you'll receive a password reset link.</p> <a href="/workspace/login" class="inline-block mt-4 text-sm text-primary hover:underline">Back to login</a> </div>` : renderTemplate`${renderComponent($$result, "Fragment", Fragment, {}, { "default": async ($$result2) => renderTemplate`${error && renderTemplate`<div class="mb-4 p-3 bg-danger/10 border border-danger/30 rounded-lg text-sm text-danger">${error}</div>`}<form method="POST" class="space-y-4"> <div> <label for="email" class="block text-sm font-medium mb-1.5">Email</label> <input type="email" id="email" name="email" required autocomplete="email" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors" placeholder="you@company.com"> </div> <button type="submit" class="w-full py-2.5 bg-primary hover:bg-primary-hover text-white rounded-lg text-sm font-medium transition-colors">Send Reset Link</button> </form> <p class="mt-4 text-center text-xs text-text-muted"> <a href="/workspace/login" class="text-primary hover:underline">Back to login</a> </p> ` })}`);
}, "C:/Sheet Metal Calculator/src/pages/workspace/forgot-password/index.astro", void 0);

const $$file = "C:/Sheet Metal Calculator/src/pages/workspace/forgot-password/index.astro";
const $$url = "/workspace/forgot-password/";

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  default: $$Index,
  file: $$file,
  prerender,
  url: $$url
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
