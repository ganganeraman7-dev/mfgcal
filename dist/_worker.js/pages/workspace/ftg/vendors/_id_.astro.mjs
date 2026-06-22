globalThis.process ??= {}; globalThis.process.env ??= {};
import { c as createAstro, a as createComponent, d as renderComponent, r as renderTemplate, m as maybeRenderHead, b as addAttribute } from '../../../../chunks/astro/server_BaikB3hC.mjs';
import { $ as $$WorkspaceLayout } from '../../../../chunks/WorkspaceLayout_BOv69cEc.mjs';
export { renderers } from '../../../../renderers.mjs';

const $$Astro = createAstro("https://mfgcal.com");
const prerender = false;
const $$id = createComponent(async ($$result, $$props, $$slots) => {
  const Astro2 = $$result.createAstro($$Astro, $$props, $$slots);
  Astro2.self = $$id;
  const user = Astro2.locals.user;
  const db = Astro2.locals.runtime.env.DB;
  const companyId = user.company_id;
  const vendorId = Astro2.params.id;
  const vendor = await db.prepare(
    `SELECT * FROM vendors WHERE id = ? AND company_id = ? `
  ).bind(vendorId, companyId).first();
  if (!vendor) return Astro2.redirect("/workspace/ftg/vendors/");
  const stats = await db.prepare(`
  SELECT
    COUNT(*) as total,
    SUM(CASE WHEN status='completed' THEN 1 ELSE 0 END) as completed,
    SUM(CASE WHEN status='delayed' THEN 1 ELSE 0 END) as delayed
  FROM ftgs WHERE vendor_id = ? AND deleted_at IS NULL
`).bind(vendorId).first();
  const total = stats?.total || 0;
  const completed = stats?.completed || 0;
  const delayed = stats?.delayed || 0;
  const ftgs = await db.prepare(
    `SELECT f.*, p.name as project_name FROM ftgs f LEFT JOIN ftg_projects p ON p.id = f.project_id WHERE f.vendor_id = ? AND f.deleted_at IS NULL ORDER BY f.created_at DESC`
  ).bind(vendorId).all();
  function statusBadge(status) {
    const map = {
      active: "bg-success/10 text-success",
      draft: "bg-gray-500/10 text-gray-400",
      in_progress: "bg-blue-500/10 text-blue-500",
      completed: "bg-success/10 text-success",
      delayed: "bg-danger/10 text-danger",
      critical: "bg-danger/10 text-danger"
    };
    return map[status] || "bg-gray-500/10 text-gray-400";
  }
  return renderTemplate`${renderComponent($$result, "WorkspaceLayout", $$WorkspaceLayout, { "title": `${vendor.name} \u2014 Vendor`, "user": user }, { "default": async ($$result2) => renderTemplate` ${maybeRenderHead()}<div class="space-y-6"> <!-- Header --> <div> <div class="flex items-center gap-2 text-sm text-text-muted mb-1"> <a href="/workspace/ftg/vendors/" class="hover:text-text">Vendors</a> <span>/</span> <span>${vendor.name}</span> </div> <h1 class="text-2xl font-bold">${vendor.name}</h1> </div> <!-- Vendor Details --> <div class="bg-surface-card border border-border rounded-xl p-5"> <h3 class="text-sm font-semibold mb-3">Vendor Details</h3> <dl class="grid sm:grid-cols-3 gap-4 text-sm"> <div><dt class="text-text-muted">Contact Person</dt><dd class="font-medium mt-0.5">${vendor.contact_name || "\u2014"}</dd></div> <div><dt class="text-text-muted">Email</dt><dd class="font-medium mt-0.5">${vendor.email || "\u2014"}</dd></div> <div><dt class="text-text-muted">Phone</dt><dd class="font-medium mt-0.5">${vendor.phone || "\u2014"}</dd></div> <div><dt class="text-text-muted">Status</dt><dd class="mt-0.5"><span${addAttribute(["px-2 py-0.5 rounded-full text-[11px] font-medium", statusBadge(vendor.status)], "class:list")}>${vendor.status.charAt(0).toUpperCase() + vendor.status.slice(1)}</span></dd></div> <div><dt class="text-text-muted">Code</dt><dd class="font-medium mt-0.5">${vendor.code || "\u2014"}</dd></div> <div><dt class="text-text-muted">Created</dt><dd class="font-medium mt-0.5">${vendor.created_at?.slice(0, 10)}</dd></div> </dl> </div> <!-- KPI Strip --> <div class="grid grid-cols-3 gap-3"> ${[
    { label: "Total FTGs", value: total, color: "text-text" },
    { label: "Completed", value: completed, color: "text-success" },
    { label: "Delayed", value: delayed, color: "text-danger" }
  ].map((k) => renderTemplate`<div class="bg-surface-card border border-border rounded-xl p-4 text-center"> <p${addAttribute(["text-2xl font-bold", k.color], "class:list")}>${k.value}</p> <p class="text-[11px] text-text-muted mt-1">${k.label}</p> </div>`)} </div> <!-- FTGs Table --> <div class="bg-surface-card border border-border rounded-xl overflow-hidden"> <div class="overflow-x-auto"> <table class="w-full text-sm"> <thead><tr class="border-b border-border text-left"> <th class="px-4 py-3 text-xs font-semibold text-text-muted uppercase tracking-wider">FTG No.</th> <th class="px-4 py-3 text-xs font-semibold text-text-muted uppercase tracking-wider">Title</th> <th class="px-4 py-3 text-xs font-semibold text-text-muted uppercase tracking-wider">Project</th> <th class="px-4 py-3 text-xs font-semibold text-text-muted uppercase tracking-wider">Due Date</th> <th class="px-4 py-3 text-xs font-semibold text-text-muted uppercase tracking-wider">Status</th> </tr></thead> <tbody class="divide-y divide-border"> ${ftgs.results.length === 0 ? renderTemplate`<tr><td colspan="5" class="px-4 py-12 text-center text-text-muted">No FTGs assigned to this vendor.</td></tr>` : ftgs.results.map((f) => renderTemplate`<tr class="hover:bg-surface-card/50 transition-colors"> <td class="px-4 py-3"><a${addAttribute(`/workspace/ftg/ftgs/${f.id}/`, "href")} class="font-mono text-xs text-primary hover:underline">${f.ftg_number}</a></td> <td class="px-4 py-3 font-medium">${f.title}</td> <td class="px-4 py-3 text-text-muted">${f.project_name || "\u2014"}</td> <td class="px-4 py-3 text-text-muted">${f.due_date || "\u2014"}</td> <td class="px-4 py-3"><span${addAttribute(["px-2 py-0.5 rounded-full text-[11px] font-medium", statusBadge(f.status)], "class:list")}>${f.status.replace(/_/g, " ")}</span></td> </tr>`)} </tbody> </table> </div> </div> </div> ` })}`;
}, "C:/Sheet Metal Calculator/src/pages/workspace/ftg/vendors/[id].astro", void 0);

const $$file = "C:/Sheet Metal Calculator/src/pages/workspace/ftg/vendors/[id].astro";
const $$url = "/workspace/ftg/vendors/[id]/";

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  default: $$id,
  file: $$file,
  prerender,
  url: $$url
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
