globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { _ as addAttribute, d as renderTemplate, h as maybeRenderHead, i as renderComponent, w as createAstro } from "./server_fpG5QRiL.mjs";
import { t as createComponent } from "./compiler_CVfhnrbZ.mjs";
import { t as renderScript } from "./script_DzCPLj4K.mjs";
import { d as resolveAccessType } from "./rbac_3zVccNoL.mjs";
import { t as $$WorkspaceLayout } from "./WorkspaceLayout_P4n7uLxt.mjs";
import { a as generateReport, n as canAccessReport, r as exportToCsv, t as REPORT_CATALOG } from "./engine_B4NMjFn5.mjs";
import { env } from "cloudflare:workers";
//#region src/pages/workspace/reports/index.astro
var reports_exports = /* @__PURE__ */ __exportAll({
	default: () => $$Index,
	file: () => $$file,
	prerender: () => false,
	url: () => $$url
});
createAstro("https://mfgcal.com");
var $$Index = createComponent(async ($$result, $$props, $$slots) => {
	const Astro = $$result.createAstro($$props, $$slots);
	Astro.self = $$Index;
	const user = Astro.locals.user;
	const db = env.DB;
	if (!user.company_id) return Astro.redirect("/workspace");
	const accessType = resolveAccessType(user);
	const availableReports = REPORT_CATALOG.filter((r) => canAccessReport(accessType, r.category));
	const categories = [...new Set(availableReports.map((r) => r.category))];
	const activeCategory = Astro.url.searchParams.get("category") || "";
	const filtered = activeCategory ? availableReports.filter((r) => r.category === activeCategory) : availableReports;
	let reportResult = null;
	let reportError = "";
	if (Astro.request.method === "POST") {
		const form = await Astro.request.formData();
		const reportId = form.get("report_id")?.toString();
		const format = form.get("format")?.toString() || "json";
		if (reportId) try {
			reportResult = await generateReport(db, reportId, {
				company_id: user.company_id,
				user_id: user.id
			});
			if (format === "csv") {
				const csv = exportToCsv(reportResult);
				return new Response(csv, { headers: {
					"Content-Type": "text/csv",
					"Content-Disposition": `attachment; filename="${reportId}.csv"`
				} });
			}
		} catch (e) {
			console.error("[Report Center Error]", e);
			reportError = "Report data unavailable. Please contact administrator.";
		}
	}
	return renderTemplate`${renderComponent($$result, "WorkspaceLayout", $$WorkspaceLayout, { "title": "Reports" }, { "default": ($$result) => renderTemplate`${maybeRenderHead($$result)}<div class="max-w-7xl mx-auto px-4 py-6 space-y-6"><h1 class="text-2xl font-bold text-text">Report Center</h1><!-- Category Tabs --><div class="flex gap-1 overflow-x-auto pb-2"><a href="/workspace/reports/"${addAttribute(["px-3 py-1.5 text-xs rounded-lg", !activeCategory ? "bg-primary text-white" : "text-text-muted hover:text-text"], "class:list")}>All</a>${categories.map((c) => renderTemplate`<a${addAttribute(`/workspace/reports/?category=${c}`, "href")}${addAttribute(["px-3 py-1.5 text-xs rounded-lg capitalize", activeCategory === c ? "bg-primary text-white" : "text-text-muted hover:text-text"], "class:list")}>${c}</a>`)}</div>${reportError && renderTemplate`<div class="bg-danger/10 border border-danger/30 rounded-lg p-3 text-sm text-danger">${reportError}</div>`}<!-- Report List --><div class="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">${filtered.map((r) => renderTemplate`<div class="bg-surface-card border border-border rounded-xl p-4 flex flex-col justify-between"><div><p class="text-sm font-medium text-text">${r.name}</p><p class="text-xs text-text-muted mt-1">${r.description}</p><span class="inline-block mt-2 text-[10px] px-2 py-0.5 bg-primary/10 text-primary rounded-full capitalize">${r.category}</span></div><div class="flex gap-2 mt-3"><form method="POST"><input type="hidden" name="report_id"${addAttribute(r.id, "value")}><input type="hidden" name="format" value="json"><button class="text-xs text-primary hover:underline">View</button></form><form method="POST"><input type="hidden" name="report_id"${addAttribute(r.id, "value")}><input type="hidden" name="format" value="csv"><button class="text-xs text-text-muted hover:text-text">CSV ↓</button></form></div></div>`)}</div><!-- Report Output -->${reportResult && renderTemplate`<div id="report-output" class="bg-surface-card border border-border rounded-xl p-4"><div class="flex items-center justify-between mb-4"><h2 class="text-sm font-semibold">${reportResult.title}</h2><span class="text-xs text-text-muted">${new Date(reportResult.generated_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}</span></div>${reportResult.kpis && reportResult.kpis.length > 0 && renderTemplate`<div class="grid grid-cols-2 sm:grid-cols-5 gap-3 mb-4">${reportResult.kpis.map((k) => renderTemplate`<div class="bg-[#12121f] rounded-lg p-2"><p class="text-[10px] text-text-muted">${k.label}</p><p class="text-sm font-semibold">${k.value}</p></div>`)}</div>`}${reportResult.columns.length > 0 ? renderTemplate`<div class="overflow-x-auto"><table class="w-full text-xs"><thead><tr class="text-text-muted border-b border-border">${reportResult.columns.map((c) => renderTemplate`<th class="text-left py-2 px-2">${c}</th>`)}</tr></thead><tbody>${reportResult.rows.slice(0, 50).map((row) => renderTemplate`<tr class="border-b border-border/50 hover:bg-white/5">${Object.values(row).map((val) => renderTemplate`<td class="py-2 px-2">${val ?? "—"}</td>`)}</tr>`)}</tbody></table>${reportResult.rows.length > 50 && renderTemplate`<p class="text-xs text-text-muted mt-2">Showing 50 of ${reportResult.rows.length} rows. Export CSV for full data.</p>`}${reportResult.rows.length === 0 && renderTemplate`<p class="text-xs text-text-muted py-4 text-center">No data found for this report.</p>`}</div>` : !reportResult.kpis?.length && renderTemplate`<p class="text-xs text-text-muted py-4 text-center">No data found for this report.</p>`}</div>`}</div>${reportResult && renderTemplate`${renderScript($$result, "C:/Sheet Metal Calculator/src/pages/workspace/reports/index.astro?astro&type=script&index=0&lang.ts")}`}` })}`;
}, "C:/Sheet Metal Calculator/src/pages/workspace/reports/index.astro", void 0);
var $$file = "C:/Sheet Metal Calculator/src/pages/workspace/reports/index.astro";
var $$url = "/workspace/reports/";
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/reports/index@_@astro
var page = () => reports_exports;
//#endregion
export { page };
