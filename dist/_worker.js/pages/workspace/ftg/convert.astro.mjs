globalThis.process ??= {}; globalThis.process.env ??= {};
import { c as createAstro, a as createComponent } from '../../../chunks/astro/server_BaikB3hC.mjs';
export { renderers } from '../../../renderers.mjs';

const $$Astro = createAstro("https://mfgcal.com");
const prerender = false;
const $$Convert = createComponent(async ($$result, $$props, $$slots) => {
  const Astro2 = $$result.createAstro($$Astro, $$props, $$slots);
  Astro2.self = $$Convert;
  if (Astro2.request.method !== "POST") return new Response("Method not allowed", { status: 405 });
  const user = Astro2.locals.user;
  const db = Astro2.locals.runtime.env.DB;
  const companyId = user.company_id;
  const body = await Astro2.request.json();
  const rfqId = body.rfq_id;
  if (!rfqId) return new Response(JSON.stringify({ error: "rfq_id required" }), { status: 400 });
  const rfq = await db.prepare(
    `SELECT id, rfq_number, part_name, customer_id, sop_date, status FROM rfqs WHERE id = ? AND company_id = ? AND status = 'won'`
  ).bind(rfqId, companyId).first();
  if (!rfq) return new Response(JSON.stringify({ error: "RFQ not found or not in Won status" }), { status: 404 });
  const existing = await db.prepare(
    `SELECT id FROM ftg_projects WHERE rfq_id = ? AND company_id = ?`
  ).bind(rfqId, companyId).first();
  if (existing) return new Response(JSON.stringify({ error: "Already converted", project_id: existing.id }), { status: 409 });
  const projectId = crypto.randomUUID();
  const projectCode = `FTG-${rfq.rfq_number}`;
  await db.prepare(
    `INSERT INTO ftg_projects (id, company_id, name, project_code, customer_id, sop_date, rfq_id, rfq_number, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active', datetime('now'), datetime('now'))`
  ).bind(projectId, companyId, rfq.part_name || `Project ${rfq.rfq_number}`, projectCode, rfq.customer_id, rfq.sop_date, rfqId, rfq.rfq_number).run();
  return new Response(JSON.stringify({ success: true, project_id: projectId, project_code: projectCode }), {
    status: 200,
    headers: { "Content-Type": "application/json" }
  });
}, "C:/Sheet Metal Calculator/src/pages/workspace/ftg/convert.astro", void 0);

const $$file = "C:/Sheet Metal Calculator/src/pages/workspace/ftg/convert.astro";
const $$url = "/workspace/ftg/convert/";

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  default: $$Convert,
  file: $$file,
  prerender,
  url: $$url
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
