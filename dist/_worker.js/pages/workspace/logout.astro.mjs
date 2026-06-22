globalThis.process ??= {}; globalThis.process.env ??= {};
import { c as createAstro, a as createComponent } from '../../chunks/astro/server_BaikB3hC.mjs';
import { getSessionIdFromCookie, validateSession, deleteSession, clearSessionCookie } from '../../chunks/auth_DRj2xFr9.mjs';
import { l as logAudit, g as getClientIp } from '../../chunks/audit_Da4RSEQ0.mjs';
export { renderers } from '../../renderers.mjs';

const $$Astro = createAstro("https://mfgcal.com");
const prerender = false;
const $$Index = createComponent(async ($$result, $$props, $$slots) => {
  const Astro2 = $$result.createAstro($$Astro, $$props, $$slots);
  Astro2.self = $$Index;
  const db = Astro2.locals.runtime.env.DB;
  const sessionId = getSessionIdFromCookie(Astro2.request.headers.get("cookie"));
  if (sessionId) {
    const result = await validateSession(db, sessionId);
    if (result) {
      await logAudit(db, { userId: result.user.id, userEmail: result.user.email, action: "auth.logout", entityType: "auth", ipAddress: getClientIp(Astro2.request) });
    }
    await deleteSession(db, sessionId);
  }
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
