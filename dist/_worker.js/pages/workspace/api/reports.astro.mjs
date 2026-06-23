globalThis.process ??= {}; globalThis.process.env ??= {};
import { R as REPORT_CATALOG, c as canAccessReport, g as generateReport, e as exportToCsv, a as exportToExcelXml } from '../../../chunks/engine_CeCzwRq6.mjs';
export { renderers } from '../../../renderers.mjs';

const prerender = false;
const json = (d, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { "Content-Type": "application/json" } });
const GET = async ({ locals }) => {
  const user = locals.user;
  if (!user) return json({ error: "Unauthorized" }, 401);
  return json(REPORT_CATALOG.filter((r) => canAccessReport(user.role, r.category)));
};
const POST = async ({ locals, request }) => {
  const user = locals.user;
  if (!user) return json({ error: "Unauthorized" }, 401);
  if (!user.company_id) return json({ error: "No workspace" }, 403);
  const db = locals.runtime.env.DB;
  const body = await request.json();
  try {
    if (!canAccessReport(user.role, body.category || "")) return json({ error: "Access denied" }, 403);
    const result = await generateReport(db, body.report_id, { company_id: user.company_id, ...body.filters, user_id: user.id });
    if (body.format === "csv") {
      const csv = exportToCsv(result);
      return new Response(csv, { headers: { "Content-Type": "text/csv", "Content-Disposition": `attachment; filename="${body.report_id}.csv"` } });
    }
    if (body.format === "excel") {
      const xml = exportToExcelXml(result);
      return new Response(xml, { headers: { "Content-Type": "application/vnd.ms-excel", "Content-Disposition": `attachment; filename="${body.report_id}.xls"` } });
    }
    return json(result);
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
