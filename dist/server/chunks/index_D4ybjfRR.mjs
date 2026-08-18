globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { _ as addAttribute, d as renderTemplate, h as maybeRenderHead, i as renderComponent, w as createAstro } from "./server_fpG5QRiL.mjs";
import { t as createComponent } from "./compiler_CVfhnrbZ.mjs";
import { t as renderScript } from "./script_DzCPLj4K.mjs";
import { d as resolveAccessType } from "./rbac_DWywGumT.mjs";
import { t as $$WorkspaceLayout } from "./WorkspaceLayout_mA29_NsY.mjs";
import { a as generateReport, n as canAccessReport, r as exportToCsv, t as REPORT_CATALOG } from "./engine_CIHiRTil.mjs";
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
	let activeReportId = "";
	if (Astro.request.method === "POST") {
		const form = await Astro.request.formData();
		const reportId = form.get("report_id")?.toString();
		const format = form.get("format")?.toString() || "json";
		const dateFrom = form.get("date_from")?.toString();
		const dateTo = form.get("date_to")?.toString();
		const projectStatus = form.get("project_status")?.toString();
		const customerId = form.get("customer_id")?.toString();
		if (reportId) {
			activeReportId = reportId;
			try {
				const filters = {
					company_id: user.company_id,
					user_id: user.id
				};
				if (dateFrom) filters.date_from = dateFrom;
				if (dateTo) filters.date_to = dateTo;
				if (projectStatus) filters.project_status = projectStatus;
				if (customerId) filters.customer_id = customerId;
				reportResult = await generateReport(db, reportId, filters);
				if (format === "csv") {
					const csv = exportToCsv(reportResult);
					return new Response(csv, { headers: {
						"Content-Type": "text/csv; charset=utf-8",
						"Content-Disposition": `attachment; filename="${reportId}_${(/* @__PURE__ */ new Date()).toISOString().slice(0, 10)}.csv"`
					} });
				}
			} catch (e) {
				console.error("[Report Center Error]", e);
				reportError = e.message || "Report generation failed. Please try again.";
			}
		}
	}
	const categoryLabels = {
		executive: "Executive",
		rfq: "RFQ",
		project: "Project",
		customer: "Customer"
	};
	const categoryIcons = {
		executive: "📊",
		rfq: "📋",
		project: "🏗️",
		customer: "👥"
	};
	function formatKpiValue(label, value) {
		if (value === null || value === void 0 || value === "—") return "—";
		const lowerLabel = label.toLowerCase();
		if (lowerLabel.includes("value") || lowerLabel.includes("pipeline")) {
			const num = Number(value);
			if (isNaN(num)) return String(value);
			if (num >= 1e7) return `₹${(num / 1e7).toFixed(2)} Cr`;
			if (num >= 1e5) return `₹${(num / 1e5).toFixed(2)} L`;
			if (num >= 1e3) return `₹${num.toLocaleString("en-IN")}`;
			return `₹${num}`;
		}
		if (typeof value === "number" && value > 999) return value.toLocaleString("en-IN");
		return String(value);
	}
	function getKpiColor(label) {
		const lower = label.toLowerCase();
		if (lower.includes("won") && !lower.includes("value")) return {
			bg: "bg-emerald-500/10 border border-emerald-500/30",
			text: "text-emerald-400",
			accent: "text-emerald-300"
		};
		if (lower.includes("won") && lower.includes("value")) return {
			bg: "bg-emerald-500/10 border border-emerald-500/30",
			text: "text-emerald-400",
			accent: "text-emerald-300"
		};
		if (lower.includes("lost") && !lower.includes("value")) return {
			bg: "bg-red-500/10 border border-red-500/30",
			text: "text-red-400",
			accent: "text-red-300"
		};
		if (lower.includes("lost") && lower.includes("value")) return {
			bg: "bg-red-500/10 border border-red-500/30",
			text: "text-red-400",
			accent: "text-red-300"
		};
		if (lower.includes("win rate")) return {
			bg: "bg-blue-500/10 border border-blue-500/30",
			text: "text-blue-400",
			accent: "text-blue-300"
		};
		if (lower.includes("pipeline")) return {
			bg: "bg-purple-500/10 border border-purple-500/30",
			text: "text-purple-400",
			accent: "text-purple-300"
		};
		if (lower.includes("overdue") || lower.includes("risk") || lower.includes("delay")) return {
			bg: "bg-orange-500/10 border border-orange-500/30",
			text: "text-orange-400",
			accent: "text-orange-300"
		};
		if (lower.includes("total") || lower.includes("open")) return {
			bg: "bg-sky-500/10 border border-sky-500/30",
			text: "text-sky-400",
			accent: "text-sky-300"
		};
		if (lower.includes("active")) return {
			bg: "bg-indigo-500/10 border border-indigo-500/30",
			text: "text-indigo-400",
			accent: "text-indigo-300"
		};
		if (lower.includes("cycle") || lower.includes("age") || lower.includes("margin")) return {
			bg: "bg-teal-500/10 border border-teal-500/30",
			text: "text-teal-400",
			accent: "text-teal-300"
		};
		return {
			bg: "bg-surface-elevated border border-border",
			text: "text-text-muted",
			accent: "text-text"
		};
	}
	function formatCellValue(val, col) {
		if (val === null || val === void 0 || val === "") return "—";
		const lowerCol = col.toLowerCase();
		if (lowerCol.includes("value") || lowerCol === "pipeline value" || lowerCol === "won value" || lowerCol === "avg rfq value") {
			const num = Number(val);
			if (!isNaN(num) && num > 0) {
				if (num >= 1e7) return `₹${(num / 1e7).toFixed(2)} Cr`;
				if (num >= 1e5) return `₹${(num / 1e5).toFixed(2)} L`;
				return `₹${num.toLocaleString("en-IN")}`;
			}
			if (num === 0) return "₹0";
		}
		if ((lowerCol.includes("created") || lowerCol.includes("date") || lowerCol.includes("time")) && typeof val === "string" && val.includes("T")) try {
			return new Date(val).toLocaleDateString("en-IN", {
				day: "2-digit",
				month: "short",
				year: "numeric"
			});
		} catch {
			return String(val);
		}
		if (lowerCol === "outcome") {
			if (val === "won") return "✅ Won";
			if (val === "lost") return "❌ Lost";
		}
		if (lowerCol === "status") return String(val).replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
		return String(val);
	}
	return renderTemplate`${renderComponent($$result, "WorkspaceLayout", $$WorkspaceLayout, { "title": "Report Center" }, { "default": ($$result) => renderTemplate`${maybeRenderHead($$result)}<div class="max-w-7xl mx-auto px-4 py-6 space-y-6"><div class="flex items-center justify-between"><h1 class="text-2xl font-bold text-text">Report Center</h1><span class="text-xs text-text-muted">${availableReports.length} reports available</span></div><!-- Category Tabs --><div class="flex gap-1 overflow-x-auto pb-2"><a href="/workspace/reports/"${addAttribute(["px-3 py-1.5 text-xs rounded-lg font-medium transition-colors", !activeCategory ? "bg-primary text-white" : "text-text-muted hover:text-text hover:bg-white/5"], "class:list")}>All</a>${categories.map((c) => renderTemplate`<a${addAttribute(`/workspace/reports/?category=${c}`, "href")}${addAttribute(["px-3 py-1.5 text-xs rounded-lg font-medium transition-colors", activeCategory === c ? "bg-primary text-white" : "text-text-muted hover:text-text hover:bg-white/5"], "class:list")}>${categoryIcons[c]} ${categoryLabels[c] || c}</a>`)}</div>${reportError && renderTemplate`<div class="bg-danger/10 border border-danger/30 rounded-lg p-3 text-sm text-danger">${reportError}</div>`}<!-- Report Cards --><div class="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">${filtered.map((r) => renderTemplate`<div${addAttribute(["bg-surface-card border rounded-xl p-4 flex flex-col justify-between transition-colors", activeReportId === r.id ? "border-primary/50 ring-1 ring-primary/20" : "border-border"], "class:list")}><div><div class="flex items-start justify-between"><p class="text-sm font-medium text-text">${r.name}</p><span class="text-[10px] px-2 py-0.5 bg-primary/10 text-primary rounded-full capitalize whitespace-nowrap ml-2">${categoryLabels[r.category] || r.category}</span></div><p class="text-xs text-text-muted mt-1.5 line-clamp-2">${r.description}</p></div><div class="flex gap-2 mt-3 pt-3 border-t border-border/50"><form method="POST" class="flex-1"><input type="hidden" name="report_id"${addAttribute(r.id, "value")}><input type="hidden" name="format" value="json"><button class="w-full text-xs text-primary hover:text-primary/80 font-medium py-1 rounded hover:bg-primary/5 transition-colors">View Report</button></form><form method="POST"><input type="hidden" name="report_id"${addAttribute(r.id, "value")}><input type="hidden" name="format" value="csv"><button class="text-xs text-text-muted hover:text-text px-2 py-1 rounded hover:bg-white/5 transition-colors" title="Export CSV">CSV ↓</button></form></div></div>`)}</div><!-- Report Output -->${reportResult && renderTemplate`<div id="report-output" class="bg-surface-card border border-border rounded-xl p-5 mt-6"><div class="flex items-center justify-between mb-3"><h2 class="text-base font-semibold text-text">${reportResult.title}</h2><div class="flex items-center gap-3"><form method="POST" class="inline"><input type="hidden" name="report_id"${addAttribute(activeReportId, "value")}><input type="hidden" name="format" value="csv"><button class="text-xs text-primary hover:underline font-medium">Export CSV</button></form><span class="text-[10px] text-text-muted">${new Date(reportResult.generated_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}</span></div></div><p class="text-xs text-text-muted mb-5">${reportResult.description}</p>${reportResult.kpis && reportResult.kpis.length > 0 && renderTemplate`<div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-6 gap-3 mb-6">${reportResult.kpis.map((k) => {
		const colors = getKpiColor(k.label);
		return renderTemplate`<div${addAttribute(`rounded-xl p-4 ${colors.bg}`, "class")}><p${addAttribute(`text-[11px] font-semibold uppercase tracking-wider ${colors.text}`, "class")}>${k.label}</p><p${addAttribute(`text-lg font-bold mt-1.5 ${colors.accent}`, "class")}>${formatKpiValue(k.label, k.value)}</p></div>`;
	})}</div>`}${reportResult.columns.length > 0 ? renderTemplate`<div class="overflow-x-auto rounded-lg border border-border/50"><table class="w-full text-xs"><thead><tr class="bg-surface-elevated/50">${reportResult.columns.map((col) => renderTemplate`<th class="text-left py-2.5 px-3 font-semibold text-text-muted uppercase text-[10px] tracking-wider whitespace-nowrap border-b border-border/50">${col}</th>`)}</tr></thead><tbody>${reportResult.rows.slice(0, 100).map((row, idx) => renderTemplate`<tr${addAttribute(["hover:bg-white/5 transition-colors", idx % 2 === 0 ? "" : "bg-white/[0.02]"], "class:list")}>${Object.entries(row).map(([key, val]) => {
		const colIdx = Object.keys(row).indexOf(key);
		return renderTemplate`<td class="py-2 px-3 whitespace-nowrap text-text border-b border-border/20">${formatCellValue(val, reportResult.columns[colIdx] || key)}</td>`;
	})}</tr>`)}</tbody></table>${reportResult.totals && Object.keys(reportResult.totals).length > 0 && renderTemplate`<div class="mt-0 p-3 bg-surface-elevated/30 border-t border-border/50 text-xs flex flex-wrap gap-4">${Object.entries(reportResult.totals).map(([key, val]) => renderTemplate`<span class="text-text"><strong class="text-text-muted mr-1">${key.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())}:</strong>${typeof val === "number" ? val.toLocaleString("en-IN") : val}</span>`)}</div>`}</div>` : !reportResult.kpis?.length && renderTemplate`<div class="py-8 text-center"><p class="text-sm text-text-muted">No records found for the selected filters.</p></div>`}${reportResult.rows && reportResult.rows.length > 100 && renderTemplate`<p class="text-xs text-text-muted mt-3">Showing 100 of ${reportResult.rows.length} rows. Export CSV for full data.</p>`}${reportResult.rows && reportResult.rows.length > 0 && reportResult.rows.length <= 100 && renderTemplate`<p class="text-xs text-text-muted mt-3">${reportResult.rows.length} row${reportResult.rows.length !== 1 ? "s" : ""}</p>`}${reportResult.rows && reportResult.rows.length === 0 && reportResult.columns.length > 0 && renderTemplate`<div class="py-8 text-center"><p class="text-sm text-text-muted">No records found for the selected filters.</p></div>`}</div>`}</div>${reportResult && renderTemplate`${renderScript($$result, "C:/Sheet Metal Calculator/src/pages/workspace/reports/index.astro?astro&type=script&index=0&lang.ts")}`}` })}`;
}, "C:/Sheet Metal Calculator/src/pages/workspace/reports/index.astro", void 0);
var $$file = "C:/Sheet Metal Calculator/src/pages/workspace/reports/index.astro";
var $$url = "/workspace/reports/";
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/reports/index@_@astro
var page = () => reports_exports;
//#endregion
export { page };
