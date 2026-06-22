globalThis.process ??= {}; globalThis.process.env ??= {};
import { c as createAstro, a as createComponent } from '../../../../chunks/astro/server_BaikB3hC.mjs';
export { renderers } from '../../../../renderers.mjs';

const $$Astro = createAstro("https://mfgcal.com");
const prerender = false;
const $$UpdateActivity = createComponent(async ($$result, $$props, $$slots) => {
  const Astro2 = $$result.createAstro($$Astro, $$props, $$slots);
  Astro2.self = $$UpdateActivity;
  if (Astro2.request.method !== "POST") return new Response("Method not allowed", { status: 405 });
  const user = Astro2.locals.user;
  const db = Astro2.locals.runtime.env.DB;
  const body = await Astro2.request.json();
  const { activity_id, status, remarks, actual_start_date, actual_end_date } = body;
  if (!activity_id) return new Response(JSON.stringify({ error: "activity_id required" }), { status: 400 });
  const activity = await db.prepare(
    `SELECT a.id, f.company_id, f.vendor_id FROM ftg_activities a JOIN ftgs f ON f.id = a.ftg_id WHERE a.id = ?`
  ).bind(activity_id).first();
  if (!activity) return new Response(JSON.stringify({ error: "Not found" }), { status: 404 });
  if (activity.company_id !== user.company_id && activity.vendor_id !== user.vendor_id) {
    return new Response(JSON.stringify({ error: "Forbidden" }), { status: 403 });
  }
  const updates = ["updated_at = datetime('now')"];
  const params = [];
  if (status) {
    updates.push("status = ?");
    params.push(status);
  }
  if (remarks !== void 0) {
    updates.push("remarks = ?");
    params.push(remarks);
  }
  if (actual_start_date !== void 0) {
    updates.push("actual_start_date = ?");
    params.push(actual_start_date || null);
  }
  if (actual_end_date !== void 0) {
    updates.push("actual_end_date = ?");
    params.push(actual_end_date || null);
  }
  params.push(activity_id);
  await db.prepare(`UPDATE ftg_activities SET ${updates.join(", ")} WHERE id = ?`).bind(...params).run();
  return new Response(JSON.stringify({ success: true }), { status: 200, headers: { "Content-Type": "application/json" } });
}, "C:/Sheet Metal Calculator/src/pages/workspace/ftg/api/update-activity.astro", void 0);

const $$file = "C:/Sheet Metal Calculator/src/pages/workspace/ftg/api/update-activity.astro";
const $$url = "/workspace/ftg/api/update-activity/";

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  default: $$UpdateActivity,
  file: $$file,
  prerender,
  url: $$url
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
