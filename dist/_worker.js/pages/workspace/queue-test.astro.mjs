globalThis.process ??= {}; globalThis.process.env ??= {};
import { c as createAstro, a as createComponent, e as renderHead, r as renderTemplate } from '../../chunks/astro/server_mi8S-P_H.mjs';
export { renderers } from '../../renderers.mjs';

const $$Astro = createAstro("https://mfgcal.com");
const prerender = false;
const $$QueueTest = createComponent(async ($$result, $$props, $$slots) => {
  const Astro2 = $$result.createAstro($$Astro, $$props, $$slots);
  Astro2.self = $$QueueTest;
  const user = Astro2.locals.user;
  const db = Astro2.locals.runtime?.env?.DB;
  let error = "";
  let data = [];
  try {
    if (user && db) {
      const result = await db.prepare(`SELECT status, COUNT(*) as cnt FROM rfqs WHERE company_id = ? AND status NOT IN ('won','lost') GROUP BY status ORDER BY cnt DESC`).bind(user.company_id).all();
      data = result.results || [];
    } else {
      error = "No user or DB";
    }
  } catch (e) {
    error = e.message;
  }
  return renderTemplate`<html><head><title>Queue Test</title>${renderHead()}</head> <body style="background:#111;color:#eee;font-family:sans-serif;padding:40px"> <h1>Queue Debug</h1> <p>User: ${user?.email || "none"}</p> <p>Company: ${user?.company_id || "none"}</p> <p>Error: ${error || "none"}</p> <h2>Data (${data.length} rows)</h2> <ul> ${data.map((d) => renderTemplate`<li>${d.status}: ${d.cnt}</li>`)} </ul> </body></html>`;
}, "C:/Sheet Metal Calculator/src/pages/workspace/queue-test.astro", void 0);

const $$file = "C:/Sheet Metal Calculator/src/pages/workspace/queue-test.astro";
const $$url = "/workspace/queue-test/";

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  default: $$QueueTest,
  file: $$file,
  prerender,
  url: $$url
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
