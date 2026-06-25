globalThis.process ??= {}; globalThis.process.env ??= {};
import { c as createAstro, a as createComponent, f as renderComponent, r as renderTemplate, m as maybeRenderHead, b as addAttribute, g as renderScript } from '../../chunks/astro/server_mi8S-P_H.mjs';
import { $ as $$WorkspaceLayout } from '../../chunks/WorkspaceLayout_Bt10In9T.mjs';
import { R as REPORT_CATALOG, c as canAccessReport, g as generateReport, e as exportToCsv } from '../../chunks/engine_CeCzwRq6.mjs';
import { r as resolveAccessType } from '../../chunks/rbac_kD9lRziG.mjs';
export { renderers } from '../../renderers.mjs';

const $$Astro = createAstro("https://mfgcal.com");
const prerender = false;
const $$Index = createComponent(async ($$result, $$props, $$slots) => {
  const Astro2 = $$result.createAstro($$Astro, $$props, $$slots);
  Astro2.self = $$Index;
  const user = Astro2.locals.user;
  const db = Astro2.locals.runtime.env.DB;
  if (!user.company_id) return Astro2.redirect("/workspace");
  const accessType = resolveAccessType(user);
  const availableReports = REPORT_CATALOG.filter((r) => canAccessReport(accessType, r.category));
  const categories = [...new Set(availableReports.map((r) => r.category))];
  const activeCategory = Astro2.url.searchParams.get("category") || "";
  const filtered = activeCategory ? availableReports.filter((r) => r.category === activeCategory) : availableReports;
  let reportResult = null;
  let reportError = "";
  if (Astro2.request.method === "POST") {
    const form = await Astro2.request.formData();
    const reportId = form.get("report_id")?.toString();
    const format = form.get("format")?.toString() || "json";
    if (reportId) {
      try {
        reportResult = await generateReport(db, reportId, { company_id: user.company_id, user_id: user.id });
        if (format === "csv") {
          const csv = exportToCsv(reportResult);
          return new Response(csv, { headers: { "Content-Type": "text/csv", "Content-Disposition": `attachment; filename="${reportId}.csv"` } });
        }
      } catch (e) {
        console.error("[Report Center Error]", e);
        reportError = "Report data unavailable. Please contact administrator.";
      }
    }
  }
  return renderTemplate`${renderComponent($$result, "WorkspaceLayout", $$WorkspaceLayout, { "title": "Reports" }, { "default": async ($$result2) => renderTemplate` ${maybeRenderHead()}<div class="max-w-7xl mx-auto px-4 py-6 space-y-6"> <h1 class="text-2xl font-bold text-text">Report Center</h1> <!-- Category Tabs --> <div class="flex gap-1 overflow-x-auto pb-2"> <a href="/workspace/reports"${addAttribute(["px-3 py-1.5 text-xs rounded-lg", !activeCategory ? "bg-primary text-white" : "text-text-muted hover:text-text"], "class:list")}>All</a> ${categories.map((c) => renderTemplate`<a${addAttribute(`/workspace/reports?category=${c}`, "href")}${addAttribute(["px-3 py-1.5 text-xs rounded-lg capitalize", activeCategory === c ? "bg-primary text-white" : "text-text-muted hover:text-text"], "class:list")}>${c}</a>`)} </div> ${reportError && renderTemplate`<div class="bg-danger/10 border border-danger/30 rounded-lg p-3 text-sm text-danger">${reportError}</div>`} <!-- Report List --> <div class="grid sm:grid-cols-2 lg:grid-cols-3 gap-3"> ${filtered.map((r) => renderTemplate`<div class="bg-surface-card border border-border rounded-xl p-4 flex flex-col justify-between"> <div> <p class="text-sm font-medium text-text">${r.name}</p> <p class="text-xs text-text-muted mt-1">${r.description}</p> <span class="inline-block mt-2 text-[10px] px-2 py-0.5 bg-primary/10 text-primary rounded-full capitalize">${r.category}</span> </div> <div class="flex gap-2 mt-3"> <form method="POST"><input type="hidden" name="report_id"${addAttribute(r.id, "value")}><input type="hidden" name="format" value="json"><button class="text-xs text-primary hover:underline">View</button></form> <form method="POST"><input type="hidden" name="report_id"${addAttribute(r.id, "value")}><input type="hidden" name="format" value="csv"><button class="text-xs text-text-muted hover:text-text">CSV ↓</button></form> </div> </div>`)} </div> <!-- Report Output --> ${reportResult && renderTemplate`<div id="report-output" class="bg-surface-card border border-border rounded-xl p-4"> <div class="flex items-center justify-between mb-4"> <h2 class="text-sm font-semibold">${reportResult.title}</h2> <span class="text-xs text-text-muted">${new Date(reportResult.generated_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}</span> </div> ${reportResult.kpis && reportResult.kpis.length > 0 && renderTemplate`<div class="grid grid-cols-2 sm:grid-cols-5 gap-3 mb-4"> ${reportResult.kpis.map((k) => renderTemplate`<div class="bg-[#12121f] rounded-lg p-2"> <p class="text-[10px] text-text-muted">${k.label}</p> <p class="text-sm font-semibold">${k.value}</p> </div>`)} </div>`} ${reportResult.columns.length > 0 ? renderTemplate`<div class="overflow-x-auto"> <table class="w-full text-xs"> <thead><tr class="text-text-muted border-b border-border"> ${reportResult.columns.map((c) => renderTemplate`<th class="text-left py-2 px-2">${c}</th>`)} </tr></thead> <tbody> ${reportResult.rows.slice(0, 50).map((row) => renderTemplate`<tr class="border-b border-border/50 hover:bg-white/5"> ${Object.values(row).map((val) => renderTemplate`<td class="py-2 px-2">${val ?? "\u2014"}</td>`)} </tr>`)} </tbody> </table> ${reportResult.rows.length > 50 && renderTemplate`<p class="text-xs text-text-muted mt-2">Showing 50 of ${reportResult.rows.length} rows. Export CSV for full data.</p>`} ${reportResult.rows.length === 0 && renderTemplate`<p class="text-xs text-text-muted py-4 text-center">No data found for this report.</p>`} </div>` : !reportResult.kpis?.length && renderTemplate`<p class="text-xs text-text-muted py-4 text-center">No data found for this report.</p>`} </div>`} </div> ${reportResult && renderTemplate`${renderScript($$result2, "C:/Sheet Metal Calculator/src/pages/workspace/reports/index.astro?astro&type=script&index=0&lang.ts")}`}` })}`;
}, "C:/Sheet Metal Calculator/src/pages/workspace/reports/index.astro", void 0);

const $$file = "C:/Sheet Metal Calculator/src/pages/workspace/reports/index.astro";
const $$url = "/workspace/reports/";

const _page = /*#__PURE__*/Object.freeze(/*#__PURE__*/Object.defineProperty({
  __proto__: null,
  default: $$Index,
  file: $$file,
  prerender,
  url: $$url
}, Symbol.toStringTag, { value: 'Module' }));

const page = () => _page;

export { page };
