globalThis.process ??= {}; globalThis.process.env ??= {};
import { c as createAstro, a as createComponent } from '../../../../chunks/astro/server_BaikB3hC.mjs';
import { getSessionIdFromCookie, validateSession } from '../../../../chunks/auth_DRj2xFr9.mjs';
export { renderers } from '../../../../renderers.mjs';

const $$Astro = createAstro("https://mfgcal.com");
const prerender = false;
const $$Save = createComponent(async ($$result, $$props, $$slots) => {
  const Astro2 = $$result.createAstro($$Astro, $$props, $$slots);
  Astro2.self = $$Save;
  if (Astro2.request.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), { status: 405, headers: { "Content-Type": "application/json" } });
  }
  const db = Astro2.locals.runtime.env.DB;
  const sessionId = getSessionIdFromCookie(Astro2.request.headers.get("cookie"));
  if (!sessionId) {
    return new Response(JSON.stringify({ error: "Not authenticated", redirect: "/workspace/login" }), { status: 401, headers: { "Content-Type": "application/json" } });
  }
  const result = await validateSession(db, sessionId);
  if (!result) {
    return new Response(JSON.stringify({ error: "Not authenticated", redirect: "/workspace/login" }), { status: 401, headers: { "Content-Type": "application/json" } });
  }
  const body = await Astro2.request.json();
  const { calculator_type, inputs, results, name, project_id } = body;
  if (!calculator_type || !inputs || !results) {
    return new Response(JSON.stringify({ error: "Missing required fields" }), { status: 400, headers: { "Content-Type": "application/json" } });
  }
  const id = crypto.randomUUID();
  const validProjectId = project_id ? (await db.prepare("SELECT id FROM projects WHERE id = ? AND user_id = ?").bind(project_id, result.user.id).first())?.id || null : null;
  await db.prepare("INSERT INTO saved_calculations (id, user_id, project_id, calculator_type, inputs, results, name) VALUES (?, ?, ?, ?, ?, ?, ?)").bind(id, result.user.id, validProjectId, calculator_type, JSON.stringify(inputs), JSON.stringify(results), name || null).run();
  await db.prepare("INSERT INTO activity (id, user_id, type, entity_type, entity_id, description) VALUES (?, ?, 'saved', 'calculation', ?, ?)").bind(crypto.randomUUID(), result.user.id, id, `Saved ${calculator_type} calculation`).run();
  return new Response(JSON.stringify({ success: true, id }), { status: 200, headers: { "Content-Type": "application/json" } });
}, "C:/Sheet Metal Calculator/src/pages/workspace/calculations/api/save.astro", void 0);

const $$file = "C:/Sheet Metal Calculator/src/pages/workspace/calculations/api/save.astro";
const $$url = "/workspace/calculations/api/save/";

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  default: $$Save,
  file: $$file,
  prerender,
  url: $$url
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
