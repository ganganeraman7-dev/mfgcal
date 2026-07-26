globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { _ as addAttribute, a as Fragment, d as renderTemplate, h as maybeRenderHead, i as renderComponent, w as createAstro } from "./server_fpG5QRiL.mjs";
import { t as createComponent } from "./compiler_CVfhnrbZ.mjs";
import { t as $$WorkspaceLayout } from "./WorkspaceLayout_CyPCMqYm.mjs";
import { a as createCostSheet, c as recalculateCostSheet, l as rejectCostSheet, n as calcMaterialCost, r as calcProcessCost, t as approveCostSheet, u as submitForApproval } from "./engine_hPzjm6Qx.mjs";
//#region src/pages/workspace/rfqs/[id]/costing/index.astro
var costing_exports = /* @__PURE__ */ __exportAll({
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
	const db = Astro.locals.runtime?.env?.DB;
	const { id } = Astro.params;
	if (![
		"costing",
		"management",
		"admin",
		"owner",
		"super_admin",
		"business_development",
		"sales"
	].includes(user.role)) return Astro.redirect("/workspace/403/");
	if (!db) return Astro.redirect("/workspace");
	const rfq = await db.prepare(`SELECT r.id, r.internal_rfq_number, r.part_name, c.company_name as customer_name FROM rfqs r LEFT JOIN customers c ON r.customer_id = c.id WHERE r.id = ? AND r.user_id = ?`).bind(id, user.id).first();
	if (!rfq) return Astro.redirect("/workspace/rfqs/");
	let error = "";
	let success = "";
	if (Astro.request.method === "POST") {
		const form = await Astro.request.formData();
		const action = form.get("action")?.toString() || "";
		const sheetId = form.get("cost_sheet_id")?.toString() || "";
		if (action === "save_materials") {
			await db.prepare("DELETE FROM cost_materials WHERE cost_sheet_id = ?").bind(sheetId).run();
			const count = parseInt(form.get("mat_count")?.toString() || "0");
			for (let i = 0; i < count; i++) {
				const grade = form.get(`mat_grade_${i}`)?.toString() || "";
				if (!grade) continue;
				const rate = parseFloat(form.get(`mat_rate_${i}`)?.toString() || "0");
				const blankWt = parseFloat(form.get(`mat_blank_wt_${i}`)?.toString() || "0");
				const finWt = parseFloat(form.get(`mat_fin_wt_${i}`)?.toString() || "0");
				const scrap = parseFloat(form.get(`mat_scrap_${i}`)?.toString() || "0");
				const util = parseFloat(form.get(`mat_util_${i}`)?.toString() || "100");
				const costPart = calcMaterialCost({
					raw_rate: rate,
					blank_weight: blankWt,
					scrap_pct: scrap,
					utilization_pct: util
				});
				await db.prepare("INSERT INTO cost_materials (id, cost_sheet_id, material_grade, raw_material_rate, blank_weight, finished_weight, scrap_pct, material_utilization_pct, material_cost_per_part, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)").bind(crypto.randomUUID(), sheetId, grade, rate, blankWt, finWt, scrap, util, costPart, i).run();
			}
			await recalculateCostSheet(db, sheetId);
			success = "Materials saved.";
		} else if (action === "save_processes") {
			await db.prepare("DELETE FROM cost_processes WHERE cost_sheet_id = ?").bind(sheetId).run();
			const count = parseInt(form.get("proc_count")?.toString() || "0");
			for (let i = 0; i < count; i++) {
				const name = form.get(`proc_name_${i}`)?.toString() || "";
				if (!name) continue;
				const machine = form.get(`proc_machine_${i}`)?.toString() || "";
				const cycle = parseFloat(form.get(`proc_cycle_${i}`)?.toString() || "0");
				const machRate = parseFloat(form.get(`proc_mach_rate_${i}`)?.toString() || "0");
				const labRate = parseFloat(form.get(`proc_lab_rate_${i}`)?.toString() || "0");
				const costPart = calcProcessCost({
					cycle_time_sec: cycle,
					machine_rate_hr: machRate,
					labor_rate_hr: labRate,
					setup_cost: 0
				});
				await db.prepare("INSERT INTO cost_processes (id, cost_sheet_id, process_name, machine_type, cycle_time_sec, machine_rate_per_hr, labor_rate_per_hr, process_cost_per_part, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)").bind(crypto.randomUUID(), sheetId, name, machine, cycle, machRate, labRate, costPart, i).run();
			}
			await recalculateCostSheet(db, sheetId);
			success = "Processes saved.";
		} else if (action === "save_tools") {
			await db.prepare("DELETE FROM cost_tools WHERE cost_sheet_id = ?").bind(sheetId).run();
			const count = parseInt(form.get("tool_count")?.toString() || "0");
			for (let i = 0; i < count; i++) {
				const type = form.get(`tool_type_${i}`)?.toString() || "";
				if (!type) continue;
				const cost = parseFloat(form.get(`tool_cost_${i}`)?.toString() || "0");
				const dev = parseFloat(form.get(`tool_dev_${i}`)?.toString() || "0");
				const tryout = parseFloat(form.get(`tool_tryout_${i}`)?.toString() || "0");
				const valid = parseFloat(form.get(`tool_valid_${i}`)?.toString() || "0");
				const maint = parseFloat(form.get(`tool_maint_${i}`)?.toString() || "0");
				const total = cost + dev + tryout + valid + maint;
				await db.prepare("INSERT INTO cost_tools (id, cost_sheet_id, tool_type, tool_cost, development_cost, tryout_cost, validation_cost, maintenance_cost, total_tool_cost, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)").bind(crypto.randomUUID(), sheetId, type, cost, dev, tryout, valid, maint, total, i).run();
			}
			await recalculateCostSheet(db, sheetId);
			success = "Tools saved.";
		} else if (action === "save_bought_out") {
			await db.prepare("DELETE FROM cost_bought_out WHERE cost_sheet_id = ?").bind(sheetId).run();
			const count = parseInt(form.get("bop_count")?.toString() || "0");
			for (let i = 0; i < count; i++) {
				const supplier = form.get(`bop_supplier_${i}`)?.toString() || "";
				if (!supplier) continue;
				const partName = form.get(`bop_part_${i}`)?.toString() || "";
				const quote = parseFloat(form.get(`bop_quote_${i}`)?.toString() || "0");
				const currency = form.get(`bop_currency_${i}`)?.toString() || "INR";
				await db.prepare("INSERT INTO cost_bought_out (id, cost_sheet_id, supplier_name, part_name, supplier_quote, currency, cost_per_part, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?)").bind(crypto.randomUUID(), sheetId, supplier, partName, quote, currency, quote, i).run();
			}
			await recalculateCostSheet(db, sheetId);
			success = "Bought-out parts saved.";
		} else if (action === "save_indirect") {
			const pkgMat = parseFloat(form.get("pkg_material")?.toString() || "0");
			const pkgRet = parseFloat(form.get("pkg_returnable")?.toString() || "0");
			const pkgOne = parseFloat(form.get("pkg_onetime")?.toString() || "0");
			const pkgTotal = pkgMat + pkgRet + pkgOne;
			const transport = parseFloat(form.get("log_transport")?.toString() || "0");
			const freight = parseFloat(form.get("log_freight")?.toString() || "0");
			const exportCost = parseFloat(form.get("log_export")?.toString() || "0");
			const insurance = parseFloat(form.get("log_insurance")?.toString() || "0");
			const logTotal = transport + freight + exportCost + insurance;
			const plantOH = parseFloat(form.get("oh_plant")?.toString() || "0");
			const quality = parseFloat(form.get("oh_quality")?.toString() || "0");
			const admin = parseFloat(form.get("oh_admin")?.toString() || "0");
			const energy = parseFloat(form.get("oh_energy")?.toString() || "0");
			const maintenance = parseFloat(form.get("oh_maintenance")?.toString() || "0");
			const other = parseFloat(form.get("oh_other")?.toString() || "0");
			const ohTotal = plantOH + quality + admin + energy + maintenance + other;
			await db.prepare("UPDATE cost_indirect SET packaging_material=?, returnable_packaging=?, one_time_packaging=?, packaging_cost_per_part=?, transport_cost=?, freight_cost=?, export_cost=?, insurance_cost=?, logistics_cost_per_part=?, plant_overhead=?, quality_cost=?, admin_cost=?, energy_cost=?, maintenance_cost=?, other_costs=?, overhead_cost_per_part=? WHERE cost_sheet_id=?").bind(pkgMat, pkgRet, pkgOne, pkgTotal, transport, freight, exportCost, insurance, logTotal, plantOH, quality, admin, energy, maintenance, other, ohTotal, sheetId).run();
			await recalculateCostSheet(db, sheetId);
			success = "Indirect costs saved.";
		} else if (action === "save_margin") {
			const target = parseFloat(form.get("target_margin")?.toString() || "0");
			const min = parseFloat(form.get("min_margin")?.toString() || "0");
			const recommended = parseFloat(form.get("recommended_margin")?.toString() || "0");
			const final = parseFloat(form.get("final_margin")?.toString() || "0");
			const volume = parseInt(form.get("annual_volume")?.toString() || "0");
			await db.prepare("UPDATE cost_sheets SET target_margin_pct=?, minimum_margin_pct=?, recommended_margin_pct=?, final_margin_pct=?, annual_volume=?, updated_at=datetime(\"now\") WHERE id=?").bind(target, min, recommended, final, volume, sheetId).run();
			await recalculateCostSheet(db, sheetId);
			success = "Margin saved.";
		} else if (action === "submit_approval") {
			const res = await submitForApproval(db, sheetId, user.company_id);
			if ("error" in res && res.error) error = res.error;
			else success = "Submitted for approval.";
		} else if (action === "approve") {
			const res = await approveCostSheet(db, sheetId, user.id, user.company_id);
			if ("error" in res && res.error) error = res.error;
			else success = "Cost sheet approved.";
		} else if (action === "reject") {
			const reason = form.get("rejection_reason")?.toString() || "Rejected";
			const res = await rejectCostSheet(db, sheetId, user.id, user.company_id, reason);
			if ("error" in res && res.error) error = res.error;
			else success = "Cost sheet rejected.";
		} else if (action === "recalculate") {
			await recalculateCostSheet(db, sheetId);
			success = "Totals recalculated.";
		}
	}
	let sheet = await db.prepare("SELECT * FROM cost_sheets WHERE rfq_id = ? AND company_id = ? ORDER BY version DESC LIMIT 1").bind(id, user.company_id).first();
	if (!sheet) {
		const newId = await createCostSheet(db, id, user.id, user.company_id);
		sheet = await db.prepare("SELECT * FROM cost_sheets WHERE id = ?").bind(newId).first();
	}
	const { results: materials } = await db.prepare("SELECT * FROM cost_materials WHERE cost_sheet_id = ? ORDER BY sort_order").bind(sheet.id).all();
	const { results: processes } = await db.prepare("SELECT * FROM cost_processes WHERE cost_sheet_id = ? ORDER BY sort_order").bind(sheet.id).all();
	const { results: tools } = await db.prepare("SELECT * FROM cost_tools WHERE cost_sheet_id = ? ORDER BY sort_order").bind(sheet.id).all();
	const { results: boughtOut } = await db.prepare("SELECT * FROM cost_bought_out WHERE cost_sheet_id = ? ORDER BY sort_order").bind(sheet.id).all();
	const indirect = await db.prepare("SELECT * FROM cost_indirect WHERE cost_sheet_id = ?").bind(sheet.id).first();
	const inputClass = "w-full bg-[#12121f] border border-border rounded-lg px-3 py-2 text-sm text-text focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors";
	const labelClass = "block text-xs font-medium text-text-muted mb-1";
	const isManagement = user.role === "management" || user.role === "admin" || user.role === "owner" || user.role === "super_admin" || user.role === "sales";
	const statusColors = {
		draft: "bg-yellow-500/20 text-yellow-400",
		management_approval: "bg-blue-500/20 text-blue-400",
		approved: "bg-green-500/20 text-green-400",
		rejected: "bg-red-500/20 text-red-400",
		rework: "bg-orange-500/20 text-orange-400"
	};
	const annualRevLakhs = sheet.annual_revenue ? (sheet.annual_revenue / 1e5).toFixed(2) : "0.00";
	return renderTemplate`${renderComponent($$result, "WorkspaceLayout", $$WorkspaceLayout, {
		"title": "Costing",
		"user": user
	}, { "default": ($$result) => renderTemplate`${maybeRenderHead($$result)}<div class="space-y-6 max-w-7xl mx-auto"><!-- Header --><div class="flex flex-wrap items-center justify-between gap-4"><div><h1 class="text-2xl font-bold">Cost Sheet — ${rfq.internal_rfq_number}</h1><p class="text-sm text-text-muted">${rfq.customer_name} · ${rfq.part_name}</p></div><div class="flex items-center gap-3"><span${addAttribute(`px-3 py-1 rounded-full text-xs font-medium ${statusColors[sheet.status] || "bg-gray-500/20 text-gray-400"}`, "class")}>${sheet.status.replace("_", " ")}</span>${(sheet.status === "draft" || sheet.status === "rework") && renderTemplate`<form method="POST"><input type="hidden" name="cost_sheet_id"${addAttribute(sheet.id, "value")}><button type="submit" name="action" value="submit_approval" class="px-4 py-2 bg-primary text-white text-sm font-medium rounded-lg hover:bg-primary/90 transition-colors">Submit for Approval</button></form>`}</div></div>${error && renderTemplate`<div class="bg-red-500/10 border border-red-500/30 text-red-400 px-4 py-3 rounded-lg text-sm">${error}</div>`}${success && renderTemplate`<div class="bg-green-500/10 border border-green-500/30 text-green-400 px-4 py-3 rounded-lg text-sm">${success}</div>`}<!-- Summary Card --><div class="bg-surface-card border border-border rounded-xl p-6"><div class="grid grid-cols-2 md:grid-cols-5 gap-4"><div><p class="text-xs text-text-muted">Total Cost/Part</p><p class="text-xl font-bold">₹${(sheet.total_cost_per_part || 0).toFixed(2)}</p></div><div><p class="text-xs text-text-muted">Selling Price</p><p class="text-xl font-bold text-green-400">₹${(sheet.final_price_per_part || 0).toFixed(2)}</p></div><div><p class="text-xs text-text-muted">Margin</p><p class="text-xl font-bold">${(sheet.final_margin_pct || 0).toFixed(1)}%</p></div><div><p class="text-xs text-text-muted">Annual Revenue</p><p class="text-xl font-bold">₹${annualRevLakhs} L</p></div><div><p class="text-xs text-text-muted">Status</p><p class="text-xl font-bold capitalize">${sheet.status.replace("_", " ")}</p></div></div></div><!-- Section 1: Material Costing --><details class="group bg-surface-card border border-border rounded-xl" open><summary class="px-6 py-4 cursor-pointer select-none flex items-center justify-between font-medium"><span>1. Material Costing</span><svg class="w-5 h-5 text-text-muted transition-transform group-open:rotate-180" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"></path></svg></summary><div class="px-6 pb-6 border-t border-border pt-4"><form method="POST" id="matForm"><input type="hidden" name="cost_sheet_id"${addAttribute(sheet.id, "value")}><input type="hidden" name="action" value="save_materials"><input type="hidden" name="mat_count" id="mat_count"${addAttribute(Math.max(materials.length, 1), "value")}><div class="overflow-x-auto"><table class="w-full text-sm" id="matTable"><thead><tr class="text-xs text-text-muted border-b border-border"><th class="pb-2 text-left">Material Grade</th><th class="pb-2 text-left">Rate/Kg</th><th class="pb-2 text-left">Blank Wt</th><th class="pb-2 text-left">Finished Wt</th><th class="pb-2 text-left">Scrap%</th><th class="pb-2 text-left">Util%</th><th class="pb-2 text-left">Cost/Part</th></tr></thead><tbody id="matBody">${(materials.length ? materials : [{}]).map((m, i) => renderTemplate`<tr class="border-b border-border/50"><td class="py-2 pr-2"><input${addAttribute(`mat_grade_${i}`, "name")}${addAttribute(m.material_grade || "", "value")}${addAttribute(inputClass, "class")}></td><td class="py-2 pr-2"><input type="number" step="0.01"${addAttribute(`mat_rate_${i}`, "name")}${addAttribute(m.raw_material_rate || "", "value")}${addAttribute(inputClass, "class")}></td><td class="py-2 pr-2"><input type="number" step="0.001"${addAttribute(`mat_blank_wt_${i}`, "name")}${addAttribute(m.blank_weight || "", "value")}${addAttribute(inputClass, "class")}></td><td class="py-2 pr-2"><input type="number" step="0.001"${addAttribute(`mat_fin_wt_${i}`, "name")}${addAttribute(m.finished_weight || "", "value")}${addAttribute(inputClass, "class")}></td><td class="py-2 pr-2"><input type="number" step="0.1"${addAttribute(`mat_scrap_${i}`, "name")}${addAttribute(m.scrap_pct || "", "value")}${addAttribute(inputClass, "class")}></td><td class="py-2 pr-2"><input type="number" step="0.1"${addAttribute(`mat_util_${i}`, "name")}${addAttribute(m.material_utilization_pct || "100", "value")}${addAttribute(inputClass, "class")}></td><td class="py-2 text-text-muted">${m.material_cost_per_part ? `₹${m.material_cost_per_part.toFixed(2)}` : "—"}</td></tr>`)}</tbody></table></div><div class="flex justify-between mt-3"><button type="button" onclick="addMatRow()" class="text-xs text-primary hover:underline">+ Add Row</button><button type="submit" class="px-4 py-2 bg-primary text-white text-sm rounded-lg hover:bg-primary/90">Save Materials</button></div></form></div></details><!-- Section 2: Process Costing --><details class="group bg-surface-card border border-border rounded-xl" open><summary class="px-6 py-4 cursor-pointer select-none flex items-center justify-between font-medium"><span>2. Process Costing</span><svg class="w-5 h-5 text-text-muted transition-transform group-open:rotate-180" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"></path></svg></summary><div class="px-6 pb-6 border-t border-border pt-4"><form method="POST" id="procForm"><input type="hidden" name="cost_sheet_id"${addAttribute(sheet.id, "value")}><input type="hidden" name="action" value="save_processes"><input type="hidden" name="proc_count" id="proc_count"${addAttribute(Math.max(processes.length, 1), "value")}><div class="overflow-x-auto"><table class="w-full text-sm" id="procTable"><thead><tr class="text-xs text-text-muted border-b border-border"><th class="pb-2 text-left">Process</th><th class="pb-2 text-left">Machine Type</th><th class="pb-2 text-left">Cycle Time(s)</th><th class="pb-2 text-left">Machine Rate/hr</th><th class="pb-2 text-left">Labor Rate/hr</th><th class="pb-2 text-left">Cost/Part</th></tr></thead><tbody id="procBody">${(processes.length ? processes : [{}]).map((p, i) => renderTemplate`<tr class="border-b border-border/50"><td class="py-2 pr-2"><input${addAttribute(`proc_name_${i}`, "name")}${addAttribute(p.process_name || "", "value")}${addAttribute(inputClass, "class")}></td><td class="py-2 pr-2"><input${addAttribute(`proc_machine_${i}`, "name")}${addAttribute(p.machine_type || "", "value")}${addAttribute(inputClass, "class")}></td><td class="py-2 pr-2"><input type="number" step="0.1"${addAttribute(`proc_cycle_${i}`, "name")}${addAttribute(p.cycle_time_sec || "", "value")}${addAttribute(inputClass, "class")}></td><td class="py-2 pr-2"><input type="number" step="0.01"${addAttribute(`proc_mach_rate_${i}`, "name")}${addAttribute(p.machine_rate_per_hr || "", "value")}${addAttribute(inputClass, "class")}></td><td class="py-2 pr-2"><input type="number" step="0.01"${addAttribute(`proc_lab_rate_${i}`, "name")}${addAttribute(p.labor_rate_per_hr || "", "value")}${addAttribute(inputClass, "class")}></td><td class="py-2 text-text-muted">${p.process_cost_per_part ? `₹${p.process_cost_per_part.toFixed(2)}` : "—"}</td></tr>`)}</tbody></table></div><div class="flex justify-between mt-3"><button type="button" onclick="addProcRow()" class="text-xs text-primary hover:underline">+ Add Row</button><button type="submit" class="px-4 py-2 bg-primary text-white text-sm rounded-lg hover:bg-primary/90">Save Processes</button></div></form></div></details><!-- Section 3: Tool Costing --><details class="group bg-surface-card border border-border rounded-xl"><summary class="px-6 py-4 cursor-pointer select-none flex items-center justify-between font-medium"><span>3. Tool Costing</span><svg class="w-5 h-5 text-text-muted transition-transform group-open:rotate-180" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"></path></svg></summary><div class="px-6 pb-6 border-t border-border pt-4"><form method="POST"><input type="hidden" name="cost_sheet_id"${addAttribute(sheet.id, "value")}><input type="hidden" name="action" value="save_tools"><input type="hidden" name="tool_count" id="tool_count"${addAttribute(Math.max(tools.length, 1), "value")}><div class="overflow-x-auto"><table class="w-full text-sm" id="toolTable"><thead><tr class="text-xs text-text-muted border-b border-border"><th class="pb-2 text-left">Tool Type</th><th class="pb-2 text-left">Tool Cost</th><th class="pb-2 text-left">Development</th><th class="pb-2 text-left">Tryout</th><th class="pb-2 text-left">Validation</th><th class="pb-2 text-left">Maintenance</th><th class="pb-2 text-left">Total</th></tr></thead><tbody id="toolBody">${(tools.length ? tools : [{}]).map((t, i) => renderTemplate`<tr class="border-b border-border/50"><td class="py-2 pr-2"><select${addAttribute(`tool_type_${i}`, "name")}${addAttribute(inputClass, "class")}><option value="">Select</option><option value="progressive_tool"${addAttribute(t.tool_type === "progressive_tool", "selected")}>Progressive Tool</option><option value="transfer_tool"${addAttribute(t.tool_type === "transfer_tool", "selected")}>Transfer Tool</option><option value="fixture"${addAttribute(t.tool_type === "fixture", "selected")}>Fixture</option><option value="gauge"${addAttribute(t.tool_type === "gauge", "selected")}>Gauge</option><option value="mold"${addAttribute(t.tool_type === "mold", "selected")}>Mold</option></select></td><td class="py-2 pr-2"><input type="number" step="0.01"${addAttribute(`tool_cost_${i}`, "name")}${addAttribute(t.tool_cost || "", "value")}${addAttribute(inputClass, "class")}></td><td class="py-2 pr-2"><input type="number" step="0.01"${addAttribute(`tool_dev_${i}`, "name")}${addAttribute(t.development_cost || "", "value")}${addAttribute(inputClass, "class")}></td><td class="py-2 pr-2"><input type="number" step="0.01"${addAttribute(`tool_tryout_${i}`, "name")}${addAttribute(t.tryout_cost || "", "value")}${addAttribute(inputClass, "class")}></td><td class="py-2 pr-2"><input type="number" step="0.01"${addAttribute(`tool_valid_${i}`, "name")}${addAttribute(t.validation_cost || "", "value")}${addAttribute(inputClass, "class")}></td><td class="py-2 pr-2"><input type="number" step="0.01"${addAttribute(`tool_maint_${i}`, "name")}${addAttribute(t.maintenance_cost || "", "value")}${addAttribute(inputClass, "class")}></td><td class="py-2 text-text-muted">${t.total_tool_cost ? `₹${t.total_tool_cost.toFixed(2)}` : "—"}</td></tr>`)}</tbody></table></div><div class="flex justify-between mt-3"><button type="button" onclick="addToolRow()" class="text-xs text-primary hover:underline">+ Add Row</button><button type="submit" class="px-4 py-2 bg-primary text-white text-sm rounded-lg hover:bg-primary/90">Save Tools</button></div></form></div></details><!-- Section 4: Bought-Out Parts --><details class="group bg-surface-card border border-border rounded-xl"><summary class="px-6 py-4 cursor-pointer select-none flex items-center justify-between font-medium"><span>4. Bought-Out Parts</span><svg class="w-5 h-5 text-text-muted transition-transform group-open:rotate-180" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"></path></svg></summary><div class="px-6 pb-6 border-t border-border pt-4"><form method="POST"><input type="hidden" name="cost_sheet_id"${addAttribute(sheet.id, "value")}><input type="hidden" name="action" value="save_bought_out"><input type="hidden" name="bop_count" id="bop_count"${addAttribute(Math.max(boughtOut.length, 1), "value")}><div class="overflow-x-auto"><table class="w-full text-sm" id="bopTable"><thead><tr class="text-xs text-text-muted border-b border-border"><th class="pb-2 text-left">Supplier</th><th class="pb-2 text-left">Part Name</th><th class="pb-2 text-left">Quote</th><th class="pb-2 text-left">Currency</th><th class="pb-2 text-left">Cost/Part</th></tr></thead><tbody id="bopBody">${(boughtOut.length ? boughtOut : [{}]).map((b, i) => renderTemplate`<tr class="border-b border-border/50"><td class="py-2 pr-2"><input${addAttribute(`bop_supplier_${i}`, "name")}${addAttribute(b.supplier_name || "", "value")}${addAttribute(inputClass, "class")}></td><td class="py-2 pr-2"><input${addAttribute(`bop_part_${i}`, "name")}${addAttribute(b.part_name || "", "value")}${addAttribute(inputClass, "class")}></td><td class="py-2 pr-2"><input type="number" step="0.01"${addAttribute(`bop_quote_${i}`, "name")}${addAttribute(b.supplier_quote || "", "value")}${addAttribute(inputClass, "class")}></td><td class="py-2 pr-2"><select${addAttribute(`bop_currency_${i}`, "name")}${addAttribute(inputClass, "class")}><option value="INR"${addAttribute(b.currency === "INR", "selected")}>INR</option><option value="USD"${addAttribute(b.currency === "USD", "selected")}>USD</option><option value="EUR"${addAttribute(b.currency === "EUR", "selected")}>EUR</option></select></td><td class="py-2 text-text-muted">${b.cost_per_part ? `₹${b.cost_per_part.toFixed(2)}` : "—"}</td></tr>`)}</tbody></table></div><div class="flex justify-between mt-3"><button type="button" onclick="addBopRow()" class="text-xs text-primary hover:underline">+ Add Row</button><button type="submit" class="px-4 py-2 bg-primary text-white text-sm rounded-lg hover:bg-primary/90">Save Bought-Out</button></div></form></div></details><!-- Sections 5-7: Indirect Costs (Packaging, Logistics, Overheads) --><details class="group bg-surface-card border border-border rounded-xl"><summary class="px-6 py-4 cursor-pointer select-none flex items-center justify-between font-medium"><span>5–7. Packaging, Logistics & Overheads</span><svg class="w-5 h-5 text-text-muted transition-transform group-open:rotate-180" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"></path></svg></summary><div class="px-6 pb-6 border-t border-border pt-4"><form method="POST"><input type="hidden" name="cost_sheet_id"${addAttribute(sheet.id, "value")}><input type="hidden" name="action" value="save_indirect"><h3 class="text-sm font-semibold mb-2 text-text-muted">5. Packaging</h3><div class="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6"><div><label${addAttribute(labelClass, "class")}>Material</label><input type="number" step="0.01" name="pkg_material"${addAttribute(indirect?.packaging_material || "", "value")}${addAttribute(inputClass, "class")}></div><div><label${addAttribute(labelClass, "class")}>Returnable</label><input type="number" step="0.01" name="pkg_returnable"${addAttribute(indirect?.returnable_packaging || "", "value")}${addAttribute(inputClass, "class")}></div><div><label${addAttribute(labelClass, "class")}>One-time</label><input type="number" step="0.01" name="pkg_onetime"${addAttribute(indirect?.one_time_packaging || "", "value")}${addAttribute(inputClass, "class")}></div><div><label${addAttribute(labelClass, "class")}>Cost/Part</label><p class="py-2 text-sm text-text-muted">₹${(indirect?.packaging_cost_per_part || 0).toFixed(2)}</p></div></div><h3 class="text-sm font-semibold mb-2 text-text-muted">6. Logistics</h3><div class="grid grid-cols-2 md:grid-cols-5 gap-3 mb-6"><div><label${addAttribute(labelClass, "class")}>Transport</label><input type="number" step="0.01" name="log_transport"${addAttribute(indirect?.transport_cost || "", "value")}${addAttribute(inputClass, "class")}></div><div><label${addAttribute(labelClass, "class")}>Freight</label><input type="number" step="0.01" name="log_freight"${addAttribute(indirect?.freight_cost || "", "value")}${addAttribute(inputClass, "class")}></div><div><label${addAttribute(labelClass, "class")}>Export</label><input type="number" step="0.01" name="log_export"${addAttribute(indirect?.export_cost || "", "value")}${addAttribute(inputClass, "class")}></div><div><label${addAttribute(labelClass, "class")}>Insurance</label><input type="number" step="0.01" name="log_insurance"${addAttribute(indirect?.insurance_cost || "", "value")}${addAttribute(inputClass, "class")}></div><div><label${addAttribute(labelClass, "class")}>Cost/Part</label><p class="py-2 text-sm text-text-muted">₹${(indirect?.logistics_cost_per_part || 0).toFixed(2)}</p></div></div><h3 class="text-sm font-semibold mb-2 text-text-muted">7. Overheads</h3><div class="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4"><div><label${addAttribute(labelClass, "class")}>Plant OH</label><input type="number" step="0.01" name="oh_plant"${addAttribute(indirect?.plant_overhead || "", "value")}${addAttribute(inputClass, "class")}></div><div><label${addAttribute(labelClass, "class")}>Quality</label><input type="number" step="0.01" name="oh_quality"${addAttribute(indirect?.quality_cost || "", "value")}${addAttribute(inputClass, "class")}></div><div><label${addAttribute(labelClass, "class")}>Admin</label><input type="number" step="0.01" name="oh_admin"${addAttribute(indirect?.admin_cost || "", "value")}${addAttribute(inputClass, "class")}></div><div><label${addAttribute(labelClass, "class")}>Energy</label><input type="number" step="0.01" name="oh_energy"${addAttribute(indirect?.energy_cost || "", "value")}${addAttribute(inputClass, "class")}></div><div><label${addAttribute(labelClass, "class")}>Maintenance</label><input type="number" step="0.01" name="oh_maintenance"${addAttribute(indirect?.maintenance_cost || "", "value")}${addAttribute(inputClass, "class")}></div><div><label${addAttribute(labelClass, "class")}>Other</label><input type="number" step="0.01" name="oh_other"${addAttribute(indirect?.other_costs || "", "value")}${addAttribute(inputClass, "class")}></div><div><label${addAttribute(labelClass, "class")}>Cost/Part</label><p class="py-2 text-sm text-text-muted">₹${(indirect?.overhead_cost_per_part || 0).toFixed(2)}</p></div></div><div class="flex justify-end"><button type="submit" class="px-4 py-2 bg-primary text-white text-sm rounded-lg hover:bg-primary/90">Save Indirect Costs</button></div></form></div></details><!-- Section 8: Margin Analysis --><details class="group bg-surface-card border border-border rounded-xl" open><summary class="px-6 py-4 cursor-pointer select-none flex items-center justify-between font-medium"><span>8. Margin Analysis</span><svg class="w-5 h-5 text-text-muted transition-transform group-open:rotate-180" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7"></path></svg></summary><div class="px-6 pb-6 border-t border-border pt-4"><form method="POST"><input type="hidden" name="cost_sheet_id"${addAttribute(sheet.id, "value")}><input type="hidden" name="action" value="save_margin"><div class="grid grid-cols-2 md:grid-cols-5 gap-3 mb-4"><div><label${addAttribute(labelClass, "class")}>Target Margin %</label><input type="number" step="0.1" name="target_margin"${addAttribute(sheet.target_margin_pct || "", "value")}${addAttribute(inputClass, "class")}></div><div><label${addAttribute(labelClass, "class")}>Min Margin %</label><input type="number" step="0.1" name="min_margin"${addAttribute(sheet.minimum_margin_pct || "", "value")}${addAttribute(inputClass, "class")}></div><div><label${addAttribute(labelClass, "class")}>Recommended %</label><input type="number" step="0.1" name="recommended_margin"${addAttribute(sheet.recommended_margin_pct || "", "value")}${addAttribute(inputClass, "class")}></div><div><label${addAttribute(labelClass, "class")}>Final Margin %</label><input type="number" step="0.1" name="final_margin"${addAttribute(sheet.final_margin_pct || "", "value")}${addAttribute(inputClass, "class")}></div><div><label${addAttribute(labelClass, "class")}>Annual Volume</label><input type="number" name="annual_volume"${addAttribute(sheet.annual_volume || "", "value")}${addAttribute(inputClass, "class")}></div></div><div class="grid grid-cols-3 gap-4 mb-4 p-3 bg-[#12121f] rounded-lg"><div><p class="text-xs text-text-muted">Selling Price</p><p class="font-bold text-green-400">₹${(sheet.final_price_per_part || 0).toFixed(2)}</p></div><div><p class="text-xs text-text-muted">Contribution</p><p class="font-bold">₹${((sheet.final_price_per_part || 0) - (sheet.total_cost_per_part || 0)).toFixed(2)}</p></div><div><p class="text-xs text-text-muted">Annual Revenue</p><p class="font-bold">₹${annualRevLakhs} L</p></div></div><div class="flex justify-end"><button type="submit" class="px-4 py-2 bg-primary text-white text-sm rounded-lg hover:bg-primary/90">Save Margin</button></div></form></div></details><!-- Bottom Actions --><div class="bg-surface-card border border-border rounded-xl p-4 flex flex-wrap items-center gap-3"><form method="POST" class="flex flex-wrap gap-3 w-full items-center"><input type="hidden" name="cost_sheet_id"${addAttribute(sheet.id, "value")}><button type="submit" name="action" value="recalculate" class="px-4 py-2 bg-surface-elevated border border-border text-sm rounded-lg hover:border-primary transition-colors">Recalculate</button>${(sheet.status === "draft" || sheet.status === "rework") && renderTemplate`<button type="submit" name="action" value="submit_approval" class="px-4 py-2 bg-primary text-white text-sm font-medium rounded-lg hover:bg-primary/90">Submit for Approval</button>`}${isManagement && sheet.status === "management_approval" && renderTemplate`${renderComponent($$result, "Fragment", Fragment, {}, { "default": ($$result) => renderTemplate`<button type="submit" name="action" value="approve" class="px-4 py-2 bg-green-600 text-white text-sm font-medium rounded-lg hover:bg-green-700">Approve</button><div class="flex items-center gap-2 ml-auto"><input name="rejection_reason" placeholder="Reason for rejection"${addAttribute("w-full bg-[#12121f] border border-border rounded-lg px-3 py-2 text-sm text-text focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-colors max-w-xs", "class")}><button type="submit" name="action" value="reject" class="px-4 py-2 bg-red-600 text-white text-sm font-medium rounded-lg hover:bg-red-700">Reject</button></div>` })}`}</form></div></div>` })}<script>
const ic='w-full bg-[#12121f] border border-[var(--border)] rounded-lg px-3 py-2 text-sm text-[var(--text)] focus:outline-none focus:border-[var(--primary)]';
function addMatRow(){const t=document.getElementById('matBody'),c=document.getElementById('mat_count'),n=parseInt(c.value);c.value=n+1;const r=document.createElement('tr');r.className='border-b border-[var(--border)]/50';r.innerHTML=\`<td class="py-2 pr-2"><input name="mat_grade_\${n}" class="\${ic}"/></td><td class="py-2 pr-2"><input type="number" step="0.01" name="mat_rate_\${n}" class="\${ic}"/></td><td class="py-2 pr-2"><input type="number" step="0.001" name="mat_blank_wt_\${n}" class="\${ic}"/></td><td class="py-2 pr-2"><input type="number" step="0.001" name="mat_fin_wt_\${n}" class="\${ic}"/></td><td class="py-2 pr-2"><input type="number" step="0.1" name="mat_scrap_\${n}" class="\${ic}"/></td><td class="py-2 pr-2"><input type="number" step="0.1" name="mat_util_\${n}" value="100" class="\${ic}"/></td><td class="py-2 text-[var(--text-muted)]">—</td>\`;t.appendChild(r);}
function addProcRow(){const t=document.getElementById('procBody'),c=document.getElementById('proc_count'),n=parseInt(c.value);c.value=n+1;const r=document.createElement('tr');r.className='border-b border-[var(--border)]/50';r.innerHTML=\`<td class="py-2 pr-2"><input name="proc_name_\${n}" class="\${ic}"/></td><td class="py-2 pr-2"><input name="proc_machine_\${n}" class="\${ic}"/></td><td class="py-2 pr-2"><input type="number" step="0.1" name="proc_cycle_\${n}" class="\${ic}"/></td><td class="py-2 pr-2"><input type="number" step="0.01" name="proc_mach_rate_\${n}" class="\${ic}"/></td><td class="py-2 pr-2"><input type="number" step="0.01" name="proc_lab_rate_\${n}" class="\${ic}"/></td><td class="py-2 text-[var(--text-muted)]">—</td>\`;t.appendChild(r);}
function addToolRow(){const t=document.getElementById('toolBody'),c=document.getElementById('tool_count'),n=parseInt(c.value);c.value=n+1;const r=document.createElement('tr');r.className='border-b border-[var(--border)]/50';r.innerHTML=\`<td class="py-2 pr-2"><select name="tool_type_\${n}" class="\${ic}"><option value="">Select</option><option value="progressive_tool">Progressive Tool</option><option value="transfer_tool">Transfer Tool</option><option value="fixture">Fixture</option><option value="gauge">Gauge</option><option value="mold">Mold</option></select></td><td class="py-2 pr-2"><input type="number" step="0.01" name="tool_cost_\${n}" class="\${ic}"/></td><td class="py-2 pr-2"><input type="number" step="0.01" name="tool_dev_\${n}" class="\${ic}"/></td><td class="py-2 pr-2"><input type="number" step="0.01" name="tool_tryout_\${n}" class="\${ic}"/></td><td class="py-2 pr-2"><input type="number" step="0.01" name="tool_valid_\${n}" class="\${ic}"/></td><td class="py-2 pr-2"><input type="number" step="0.01" name="tool_maint_\${n}" class="\${ic}"/></td><td class="py-2 text-[var(--text-muted)]">—</td>\`;t.appendChild(r);}
function addBopRow(){const t=document.getElementById('bopBody'),c=document.getElementById('bop_count'),n=parseInt(c.value);c.value=n+1;const r=document.createElement('tr');r.className='border-b border-[var(--border)]/50';r.innerHTML=\`<td class="py-2 pr-2"><input name="bop_supplier_\${n}" class="\${ic}"/></td><td class="py-2 pr-2"><input name="bop_part_\${n}" class="\${ic}"/></td><td class="py-2 pr-2"><input type="number" step="0.01" name="bop_quote_\${n}" class="\${ic}"/></td><td class="py-2 pr-2"><select name="bop_currency_\${n}" class="\${ic}"><option value="INR">INR</option><option value="USD">USD</option><option value="EUR">EUR</option></select></td><td class="py-2 text-[var(--text-muted)]">—</td>\`;t.appendChild(r);}
<\/script>`;
}, "C:/Sheet Metal Calculator/src/pages/workspace/rfqs/[id]/costing/index.astro", void 0);
var $$file = "C:/Sheet Metal Calculator/src/pages/workspace/rfqs/[id]/costing/index.astro";
var $$url = "/workspace/rfqs/[id]/costing/";
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/rfqs/[id]/costing/index@_@astro
var page = () => costing_exports;
//#endregion
export { page };
