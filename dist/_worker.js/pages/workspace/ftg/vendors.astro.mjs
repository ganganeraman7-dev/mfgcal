globalThis.process ??= {}; globalThis.process.env ??= {};
import { c as createAstro, a as createComponent, d as renderComponent, r as renderTemplate, m as maybeRenderHead, b as addAttribute } from '../../../chunks/astro/server_BaikB3hC.mjs';
import { $ as $$WorkspaceLayout } from '../../../chunks/WorkspaceLayout_BOv69cEc.mjs';
export { renderers } from '../../../renderers.mjs';

const $$Astro = createAstro("https://mfgcal.com");
const prerender = false;
const $$Index = createComponent(async ($$result, $$props, $$slots) => {
  const Astro2 = $$result.createAstro($$Astro, $$props, $$slots);
  Astro2.self = $$Index;
  const user = Astro2.locals.user;
  const db = Astro2.locals.runtime.env.DB;
  const companyId = user.company_id;
  const statusFilter = Astro2.url.searchParams.get("status") || "";
  let where = "v.company_id = ?";
  const params = [companyId];
  if (statusFilter) {
    where += " AND v.status = ?";
    params.push(statusFilter);
  }
  const vendors = await db.prepare(`
  SELECT v.*,
    (SELECT COUNT(*) FROM ftgs f WHERE f.vendor_id = v.id) as ftg_count
  FROM vendors v
  WHERE ${where}
  ORDER BY v.name ASC
`).bind(...params).all();
  function statusBadge(status) {
    const map = {
      active: "bg-success/10 text-success",
      delayed: "bg-warning/10 text-warning",
      critical: "bg-danger/10 text-danger"
    };
    return map[status] || "bg-gray-500/10 text-gray-400";
  }
  return renderTemplate`${renderComponent($$result, "WorkspaceLayout", $$WorkspaceLayout, { "title": "FTG Vendors", "user": user }, { "default": async ($$result2) => renderTemplate` ${maybeRenderHead()}<div class="space-y-5"> <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"> <div> <h1 class="text-2xl font-bold">Vendors</h1> <p class="text-text-muted text-sm mt-1">${vendors.results.length} vendor${vendors.results.length !== 1 ? "s" : ""}</p> </div> </div> <!-- Status Filter --> <div class="flex gap-2"> ${["", "active", "delayed", "critical"].map((s) => renderTemplate`<a${addAttribute(s ? `/workspace/ftg/vendors/?status=${s}` : "/workspace/ftg/vendors/", "href")}${addAttribute(["px-3 py-1.5 rounded-lg text-xs font-medium transition-colors", statusFilter === s ? "bg-primary text-white" : "bg-surface-card border border-border text-text-muted hover:text-text"], "class:list")}> ${s ? s.charAt(0).toUpperCase() + s.slice(1) : "All"} </a>`)} </div> <!-- Table --> <div class="bg-surface-card border border-border rounded-xl overflow-hidden"> <div class="overflow-x-auto"> <table class="w-full text-sm"> <thead> <tr class="border-b border-border text-left"> <th class="px-4 py-3 text-xs font-semibold text-text-muted uppercase tracking-wider">Name</th> <th class="px-4 py-3 text-xs font-semibold text-text-muted uppercase tracking-wider">Contact Person</th> <th class="px-4 py-3 text-xs font-semibold text-text-muted uppercase tracking-wider">Email</th> <th class="px-4 py-3 text-xs font-semibold text-text-muted uppercase tracking-wider">Phone</th> <th class="px-4 py-3 text-xs font-semibold text-text-muted uppercase tracking-wider">Status</th> <th class="px-4 py-3 text-xs font-semibold text-text-muted uppercase tracking-wider">FTG Count</th> </tr> </thead> <tbody class="divide-y divide-border"> ${vendors.results.length === 0 ? renderTemplate`<tr><td colspan="6" class="px-4 py-12 text-center text-text-muted">No vendors found.</td></tr>` : vendors.results.map((v) => renderTemplate`<tr class="hover:bg-surface-card/50 transition-colors"> <td class="px-4 py-3"> <a${addAttribute(`/workspace/ftg/vendors/${v.id}/`, "href")} class="font-medium text-primary hover:underline">${v.name}</a> </td> <td class="px-4 py-3 text-text-muted">${v.contact_name || "\u2014"}</td> <td class="px-4 py-3 text-text-muted">${v.email || "\u2014"}</td> <td class="px-4 py-3 text-text-muted">${v.phone || "\u2014"}</td> <td class="px-4 py-3"> <span${addAttribute(["px-2 py-0.5 rounded-full text-[11px] font-medium", statusBadge(v.status)], "class:list")}> ${v.status.charAt(0).toUpperCase() + v.status.slice(1)} </span> </td> <td class="px-4 py-3">${v.ftg_count}</td> </tr>`)} </tbody> </table> </div> </div> </div> ` })}`;
}, "C:/Sheet Metal Calculator/src/pages/workspace/ftg/vendors/index.astro", void 0);

const $$file = "C:/Sheet Metal Calculator/src/pages/workspace/ftg/vendors/index.astro";
const $$url = "/workspace/ftg/vendors/";

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  default: $$Index,
  file: $$file,
  prerender,
  url: $$url
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
