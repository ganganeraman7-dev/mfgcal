globalThis.process ??= {}; globalThis.process.env ??= {};
export { renderers } from '../../../renderers.mjs';

const prerender = false;
const POST = async ({ locals }) => {
  const user = locals.user;
  const db = locals.runtime.env.DB;
  if (!user) return new Response("", { status: 401 });
  await db.prepare("UPDATE users SET onboarding_completed = 1 WHERE id = ?").bind(user.id).run();
  return new Response(JSON.stringify({ ok: true }), { headers: { "Content-Type": "application/json" } });
};

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  POST,
  prerender
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
