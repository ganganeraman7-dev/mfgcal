globalThis.process ??= {}; globalThis.process.env ??= {};
import { c as createAstro, a as createComponent } from '../../chunks/astro/server_CKlUuTrP.mjs';
import { g as getSessionIdFromCookie, e as deleteSession, f as clearSessionCookie } from '../../chunks/auth_WYlVFFci.mjs';
export { renderers } from '../../renderers.mjs';

const $$Astro = createAstro("https://mfgcal.com");
const prerender = false;
const $$Index = createComponent(async ($$result, $$props, $$slots) => {
  const Astro2 = $$result.createAstro($$Astro, $$props, $$slots);
  Astro2.self = $$Index;
  const db = Astro2.locals.runtime.env.DB;
  const sessionId = getSessionIdFromCookie(Astro2.request.headers.get("cookie"));
  if (sessionId) await deleteSession(db, sessionId);
  return new Response(null, {
    status: 302,
    headers: { Location: "/workspace/login", "Set-Cookie": clearSessionCookie() }
  });
}, "C:/Sheet Metal Calculator/src/pages/workspace/logout/index.astro", void 0);

const $$file = "C:/Sheet Metal Calculator/src/pages/workspace/logout/index.astro";
const $$url = "/workspace/logout/";

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  default: $$Index,
  file: $$file,
  prerender,
  url: $$url
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
