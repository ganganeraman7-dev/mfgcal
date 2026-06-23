globalThis.process ??= {}; globalThis.process.env ??= {};
import { g as getCostingMetrics, c as compareQuotations, a as createCostSheet, r as recalculateCostSheet, s as submitForApproval, b as approveCostSheet, d as rejectCostSheet, e as createQuotation, f as submitQuotation } from '../../../chunks/engine_CDAP6eKy.mjs';
export { renderers } from '../../../renderers.mjs';

const prerender = false;
const json = (d, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { "Content-Type": "application/json" } });
const GET = async ({ locals, url }) => {
  const user = locals.user;
  if (!user) return json({ error: "Unauthorized" }, 401);
  if (!user.company_id) return json({ error: "No workspace" }, 403);
  const db = locals.runtime.env.DB;
  const action = url.searchParams.get("action");
  try {
    if (action === "metrics") return json(await getCostingMetrics(db, user.company_id));
    if (action === "compare") return json(await compareQuotations(db, url.searchParams.get("rfq_id"), user.company_id));
    return json({ error: "action required" }, 400);
  } catch (e) {
    return json({ error: e.message }, 500);
  }
};
const POST = async ({ locals, request }) => {
  const user = locals.user;
  if (!user) return json({ error: "Unauthorized" }, 401);
  if (!user.company_id) return json({ error: "No workspace" }, 403);
  const db = locals.runtime.env.DB;
  const body = await request.json();
  try {
    if (body.action === "create_sheet") return json({ id: await createCostSheet(db, body.rfq_id, user.id, user.company_id, body.currency) }, 201);
    if (body.action === "recalculate") {
      await recalculateCostSheet(db, body.cost_sheet_id);
      return json({ ok: true });
    }
    if (body.action === "submit_approval") return json(await submitForApproval(db, body.cost_sheet_id, user.company_id));
    if (body.action === "approve") return json(await approveCostSheet(db, body.cost_sheet_id, user.id, user.company_id));
    if (body.action === "reject") return json(await rejectCostSheet(db, body.cost_sheet_id, user.id, user.company_id, body.reason));
    if (body.action === "generate_quotation") return json(await createQuotation(db, body.cost_sheet_id, user.id, user.company_id, body));
    if (body.action === "submit_quotation") return json(await submitQuotation(db, body.quotation_id, user.id, user.company_id, body.method));
    return json({ error: "Invalid action" }, 400);
  } catch (e) {
    return json({ error: e.message }, 500);
  }
};

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  GET,
  POST,
  prerender
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
