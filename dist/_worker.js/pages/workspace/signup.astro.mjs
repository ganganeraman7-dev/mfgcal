globalThis.process ??= {}; globalThis.process.env ??= {};
import { c as createAstro, a as createComponent, r as renderTemplate, g as renderHead } from '../../chunks/astro/server_BaikB3hC.mjs';
/* empty css                                  */
import { createUser, createSession, getSessionCookie } from '../../chunks/auth_DRj2xFr9.mjs';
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
  if (Astro2.request.method === "POST" && db) {
    const form = await Astro2.request.formData();
    const name = form.get("name")?.toString().trim() || "";
    const email = form.get("email")?.toString().trim() || "";
    const password = form.get("password")?.toString() || "";
    const company = form.get("company")?.toString().trim() || "";
    if (!name || !email || !password || !company) error = "All fields are required.";
    else if (password.length < 8) error = "Password must be at least 8 characters.";
    else {
      try {
        const user = await createUser(db, email, password, name, company);
        if (user.company_id) {
          const PUBLIC_DOMAINS = ["gmail.com", "outlook.com", "yahoo.com", "hotmail.com", "live.com", "icloud.com", "protonmail.com", "zoho.com"];
          const domain = email.split("@")[1];
          const isPublic = PUBLIC_DOMAINS.includes(domain);
          const slug = company.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 30);
          const joinCode = `${slug.slice(0, 4).toUpperCase()}-${Math.floor(Math.random() * 9e3 + 1e3)}`;
          await db.prepare("UPDATE companies SET workspace_slug = ?, domain = ?, join_code = ? WHERE id = ?").bind(slug, isPublic ? null : domain, joinCode, user.company_id).run();
        }
        const session = await createSession(db, user.id, Astro2.request);
        return new Response(null, { status: 302, headers: { Location: "/workspace/onboarding", "Set-Cookie": getSessionCookie(session.id) } });
      } catch (e) {
        error = e.message?.includes("UNIQUE") ? "An account with this email already exists." : "Something went wrong. Please try again.";
      }
    }
  }
  return renderTemplate(_a || (_a = __template([`<html lang="en"> <head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><script>(function(){if(localStorage.getItem('theme')==='light')document.documentElement.classList.add('light')})()<\/script><link rel="preload" href="/fonts/inter-latin-wght-normal.woff2" as="font" type="font/woff2" crossorigin><title>Create Workspace \u2014 MfgCal</title><meta name="robots" content="noindex, nofollow"><link rel="icon" type="image/png" href="/favicon-96x96.png" sizes="96x96">`, '</head> <body class="bg-surface text-text font-sans antialiased min-h-screen flex items-center justify-center p-4"> <div class="w-full max-w-sm"> <div class="text-center mb-8"> <a href="/" class="text-2xl font-semibold tracking-tight">MfgCal</a> <p class="text-text-muted text-sm mt-2">Create your manufacturing workspace</p> </div> <div class="bg-surface-card border border-border rounded-xl p-6"> ', ' <a href="/workspace/auth/google" class="w-full py-2.5 border border-border rounded-lg text-sm font-medium flex items-center justify-center gap-2 hover:bg-surface-elevated transition-colors no-underline text-text"> <svg width="18" height="18" viewBox="0 0 18 18"><path d="M17.64 9.2c0-.637-.057-1.251-.164-1.84H9v3.481h4.844a4.14 4.14 0 0 1-1.796 2.716v2.259h2.908c1.702-1.567 2.684-3.875 2.684-6.615z" fill="#4285F4"></path><path d="M9 18c2.43 0 4.467-.806 5.956-2.18l-2.908-2.26c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332A8.997 8.997 0 0 0 9 18z" fill="#34A853"></path><path d="M3.964 10.71A5.41 5.41 0 0 1 3.682 9c0-.593.102-1.17.282-1.71V4.958H.957A8.996 8.996 0 0 0 0 9c0 1.452.348 2.827.957 4.042l3.007-2.332z" fill="#FBBC05"></path><path d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0A8.997 8.997 0 0 0 .957 4.958L3.964 7.29C4.672 5.163 6.656 3.58 9 3.58z" fill="#EA4335"></path></svg>\nContinue with Google\n</a> <div class="my-5 flex items-center gap-3"><div class="flex-1 h-px bg-border"></div><span class="text-xs text-text-muted">or</span><div class="flex-1 h-px bg-border"></div></div> <form method="POST" class="space-y-4" autocomplete="off"> <div> <label for="name" class="block text-sm font-medium mb-1.5">Full Name</label> <input type="text" id="name" name="name" required autocomplete="off" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors" placeholder="Rajesh Patil"> </div> <div> <label for="email" class="block text-sm font-medium mb-1.5">Work Email</label> <input type="email" id="email" name="email" required autocomplete="off" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors" placeholder="you@company.com"> </div> <div> <label for="company" class="block text-sm font-medium mb-1.5">Company Name</label> <input type="text" id="company" name="company" required autocomplete="off" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors" placeholder="Precision MFG Pvt Ltd"> </div> <div> <label for="password" class="block text-sm font-medium mb-1.5">Password</label> <input type="password" id="password" name="password" required minlength="8" autocomplete="new-password" class="w-full px-3 py-2.5 bg-surface-elevated border border-border rounded-lg text-sm focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors" placeholder="Min. 8 characters"> </div> <button type="submit" class="w-full py-3 bg-primary hover:bg-primary-hover text-white rounded-lg text-sm font-semibold transition-colors">Create Workspace \u2192</button> </form> <p class="mt-5 text-center text-xs text-text-muted">\nHave an invite? <a href="/workspace/invite/accept" class="text-primary hover:underline">Join workspace</a> \xB7 <a href="/workspace/login" class="text-primary hover:underline">Sign in</a> </p> </div> </div> </body></html>'])), renderHead(), error && renderTemplate`<div class="mb-4 p-3 bg-danger/10 border border-danger/30 rounded-lg text-sm text-danger">${error}</div>`);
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
