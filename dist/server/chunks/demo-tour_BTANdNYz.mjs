globalThis.process ??= {};
globalThis.process.env ??= {};
import { n as __exportAll } from "./rolldown-runtime_Upwk45wU.mjs";
import { _ as addAttribute, a as Fragment, d as renderTemplate, g as renderHead, i as renderComponent } from "./server_fpG5QRiL.mjs";
import { t as createComponent } from "./compiler_CVfhnrbZ.mjs";
/* empty css                 */
import { t as currencySymbol } from "./currency_CizZX6rH.mjs";
import { env } from "cloudflare:workers";
//#region src/pages/workspace/demo-tour.astro
var demo_tour_exports = /* @__PURE__ */ __exportAll({
	default: () => $$DemoTour,
	file: () => $$file,
	prerender: () => false,
	url: () => $$url
});
var $$DemoTour = createComponent(async ($$result, $$props, $$slots) => {
	const DEMO_USER_ID = "demo-user-precision-mfg";
	const FALLBACK = {
		active: 47,
		dueWeek: 12,
		projects: 18,
		won: 31,
		lost: 8,
		pipeline: 184e5,
		wonVal: 925e4,
		activity: [
			{
				type: "won",
				description: "RFQ RFQ-2026-1089 marked as Won — Tata Auto Components",
				created_at: "2026-06-11 14:30:00"
			},
			{
				type: "quote_sent",
				description: "Quote submitted for RFQ-2026-1102 — ₹8.5L",
				created_at: "2026-06-11 11:20:00"
			},
			{
				type: "created",
				description: "RFQ RFQ-2026-1150 created for Schneider Electric",
				created_at: "2026-06-11 09:15:00"
			},
			{
				type: "review",
				description: "Engineering review completed for RFQ-2026-1078",
				created_at: "2026-06-10 14:00:00"
			},
			{
				type: "won",
				description: "RFQ RFQ-2026-1034 marked as Won — Cummins India",
				created_at: "2026-06-10 10:30:00"
			},
			{
				type: "reminder",
				description: "Reminder email sent for RFQ-2026-1023",
				created_at: "2026-06-09 17:00:00"
			},
			{
				type: "lost",
				description: "RFQ RFQ-2026-1056 marked as Lost",
				created_at: "2026-06-09 12:15:00"
			},
			{
				type: "created",
				description: "RFQ RFQ-2026-1148 created for Atlas Copco",
				created_at: "2026-06-09 09:45:00"
			},
			{
				type: "updated",
				description: "Material cost updated for RFQ-2026-1067",
				created_at: "2026-06-08 15:30:00"
			}
		],
		rfqs: [
			{
				rfq_number: "RFQ-2026-1045",
				customer_name: "Tata Auto Components",
				part_name: "Motor Mount Bracket",
				material: "SS304",
				status: "costing",
				priority: "high",
				estimated_value: 45e4
			},
			{
				rfq_number: "RFQ-2026-1102",
				customer_name: "Cummins India",
				part_name: "Control Panel Enclosure",
				material: "CRCA",
				status: "quote_sent",
				priority: "medium",
				estimated_value: 32e4
			},
			{
				rfq_number: "RFQ-2026-1078",
				customer_name: "Bharat Forge",
				part_name: "Hydraulic Cover Plate",
				material: "SS304",
				status: "reviewing",
				priority: "high",
				estimated_value: 89e4
			},
			{
				rfq_number: "RFQ-2026-1023",
				customer_name: "Mahindra Engineering",
				part_name: "Battery Tray Assembly",
				material: "MS",
				status: "costing",
				priority: "critical",
				estimated_value: 125e4
			},
			{
				rfq_number: "RFQ-2026-1089",
				customer_name: "Atlas Copco",
				part_name: "Compressor Mount Frame",
				material: "MS",
				status: "won",
				priority: "medium",
				estimated_value: 56e4
			},
			{
				rfq_number: "RFQ-2026-1134",
				customer_name: "Schneider Electric",
				part_name: "Electrical Cabinet",
				material: "CRCA",
				status: "new",
				priority: "high",
				estimated_value: 28e4
			},
			{
				rfq_number: "RFQ-2026-1067",
				customer_name: "John Deere",
				part_name: "Support Frame",
				material: "MS",
				status: "costing",
				priority: "medium",
				estimated_value: 72e4
			},
			{
				rfq_number: "RFQ-2026-1150",
				customer_name: "Honeywell",
				part_name: "PLC Cabinet",
				material: "CRCA",
				status: "new",
				priority: "low",
				estimated_value: 195e3
			}
		],
		detail: {
			rfq_number: "RFQ-2026-1045",
			company_name: "Tata Auto Components",
			contact_person: "Suresh Deshmukh",
			customer_email: "suresh.deshmukh@tataauto.com",
			customer_phone: "+91 98765 43210",
			customer_location: "Pune",
			part_name: "Motor Mount Bracket",
			material: "SS304",
			thickness: 3,
			quantity: 5e3,
			estimated_value: 45e4,
			target_price: 82,
			win_probability: 72,
			rfq_source: "Existing Customer",
			status: "costing",
			priority: "high",
			rfq_received_date: "2026-05-20",
			due_date: "2026-06-18",
			sop_date: "2026-09-15",
			drawing_2d_available: 1,
			drawing_3d_available: 1,
			step_file_available: 1,
			dxf_file_available: 1
		},
		customers: [
			{
				company_name: "Tata Auto Components",
				contact_person: "Suresh Deshmukh",
				rfq_count: 12,
				won_count: 5,
				revenue: 285e4
			},
			{
				company_name: "Cummins India",
				contact_person: "Anand Joshi",
				rfq_count: 9,
				won_count: 4,
				revenue: 192e4
			},
			{
				company_name: "Atlas Copco",
				contact_person: "Sneha Naik",
				rfq_count: 8,
				won_count: 3,
				revenue: 145e4
			},
			{
				company_name: "Schneider Electric",
				contact_person: "Kavita Rane",
				rfq_count: 7,
				won_count: 2,
				revenue: 98e4
			},
			{
				company_name: "Bharat Forge",
				contact_person: "Vikram Kulkarni",
				rfq_count: 7,
				won_count: 3,
				revenue: 21e5
			},
			{
				company_name: "Mahindra Engineering",
				contact_person: "Priya Sharma",
				rfq_count: 6,
				won_count: 2,
				revenue: 135e4
			}
		],
		overdue: [{
			rfq_number: "RFQ-2026-1023",
			part_name: "Battery Tray Assembly",
			due_date: "2026-06-08"
		}, {
			rfq_number: "RFQ-2026-1085",
			part_name: "Bearing Housing Cap",
			due_date: "2026-06-10"
		}],
		dueSoon: [
			{
				rfq_number: "RFQ-2026-1092",
				part_name: "Valve Body Housing",
				due_date: "2026-06-13"
			},
			{
				rfq_number: "RFQ-2026-1045",
				part_name: "Motor Mount Bracket",
				due_date: "2026-06-14"
			},
			{
				rfq_number: "RFQ-2026-1107",
				part_name: "Exhaust Shield Plate",
				due_date: "2026-06-15"
			},
			{
				rfq_number: "RFQ-2026-1118",
				part_name: "Sensor Mount",
				due_date: "2026-06-16"
			},
			{
				rfq_number: "RFQ-2026-1134",
				part_name: "Electrical Cabinet",
				due_date: "2026-06-17"
			}
		],
		attachments: [
			{
				file_name: "Motor_Mount_Bracket_RevA.step",
				file_type: "model/step",
				file_size: 245e4
			},
			{
				file_name: "Customer_Drawing_2026-1045.pdf",
				file_type: "application/pdf",
				file_size: 185e4
			},
			{
				file_name: "Motor_Mount_Bracket_Detail.dxf",
				file_type: "application/dxf",
				file_size: 89e4
			}
		]
	};
	let activeRfqs, dueThisWeek, overdueRfqs, projectCount, wonRfqs, lostRfqs;
	let pipelineValue, wonValue, recentActivity, rfqList, detailRfq;
	let topCustomers, overdueList, dueSoonList, attachments;
	try {
		const db = env.DB;
		if (!db) throw new Error("No DB");
		[activeRfqs, dueThisWeek, overdueRfqs, projectCount, wonRfqs, lostRfqs] = await Promise.all([
			db.prepare("SELECT COUNT(*) as c FROM rfqs WHERE user_id = ? AND status NOT IN ('won','lost')").bind(DEMO_USER_ID).first(),
			db.prepare("SELECT COUNT(*) as c FROM rfqs WHERE user_id = ? AND due_date BETWEEN date('now','+5 hours','+30 minutes') AND date('now','+5 hours','+30 minutes','+7 days') AND status NOT IN ('won','lost')").bind(DEMO_USER_ID).first(),
			db.prepare("SELECT COUNT(*) as c FROM rfqs WHERE user_id = ? AND due_date < date('now','+5 hours','+30 minutes') AND status NOT IN ('won','lost')").bind(DEMO_USER_ID).first(),
			db.prepare("SELECT COUNT(*) as c FROM projects WHERE user_id = ?").bind(DEMO_USER_ID).first(),
			db.prepare("SELECT COUNT(*) as c FROM rfqs WHERE user_id = ? AND status = 'won'").bind(DEMO_USER_ID).first(),
			db.prepare("SELECT COUNT(*) as c FROM rfqs WHERE user_id = ? AND status = 'lost'").bind(DEMO_USER_ID).first()
		]);
		if (!activeRfqs?.c) throw new Error("No data");
		pipelineValue = await db.prepare("SELECT SUM(COALESCE(total_quote_value, estimated_value)) as total FROM rfqs WHERE user_id = ? AND COALESCE(total_quote_value, estimated_value) IS NOT NULL AND status IN ('quote_sent','quote_submitted')").bind(DEMO_USER_ID).first();
		wonValue = await db.prepare("SELECT SUM(COALESCE(total_quote_value, estimated_value)) as total FROM rfqs WHERE user_id = ? AND COALESCE(total_quote_value, estimated_value) IS NOT NULL AND status = 'won'").bind(DEMO_USER_ID).first();
		recentActivity = await db.prepare("SELECT type, description, created_at FROM activity WHERE user_id = ? ORDER BY created_at DESC LIMIT 10").bind(DEMO_USER_ID).all();
		rfqList = await db.prepare("SELECT r.*, c.company_name as customer_name FROM rfqs r LEFT JOIN customers c ON r.customer_id = c.id WHERE r.user_id = ? ORDER BY r.created_at DESC LIMIT 8").bind(DEMO_USER_ID).all();
		detailRfq = await db.prepare("SELECT r.*, c.company_name, c.contact_person, c.email as customer_email, c.phone as customer_phone FROM rfqs r LEFT JOIN customers c ON r.customer_id = c.id WHERE r.user_id = ? AND r.status = 'costing' AND r.priority = 'high' LIMIT 1").bind(DEMO_USER_ID).first();
		topCustomers = await db.prepare(`SELECT c.company_name, c.contact_person, c.email, (SELECT COUNT(*) FROM rfqs WHERE customer_id = c.id) as rfq_count, (SELECT COUNT(*) FROM rfqs WHERE customer_id = c.id AND status = 'won') as won_count, (SELECT SUM(COALESCE(total_quote_value, estimated_value)) FROM rfqs WHERE customer_id = c.id AND status = 'won') as revenue FROM customers c WHERE c.user_id = ? ORDER BY rfq_count DESC LIMIT 6`).bind(DEMO_USER_ID).all();
		overdueList = await db.prepare("SELECT rfq_number, part_name, due_date FROM rfqs WHERE user_id = ? AND due_date < date('now','+5 hours','+30 minutes') AND status NOT IN ('won','lost') ORDER BY due_date ASC LIMIT 4").bind(DEMO_USER_ID).all();
		dueSoonList = await db.prepare("SELECT rfq_number, part_name, due_date FROM rfqs WHERE user_id = ? AND due_date BETWEEN date('now','+5 hours','+30 minutes') AND date('now','+5 hours','+30 minutes','+7 days') AND status NOT IN ('won','lost') ORDER BY due_date ASC LIMIT 6").bind(DEMO_USER_ID).all();
		attachments = detailRfq ? await db.prepare("SELECT file_name, file_type, file_size FROM rfq_attachments WHERE rfq_id = ? LIMIT 4").bind(detailRfq.id).all() : { results: [] };
	} catch {
		activeRfqs = { c: FALLBACK.active };
		dueThisWeek = { c: FALLBACK.dueWeek };
		overdueRfqs = { c: FALLBACK.overdue.length };
		projectCount = { c: FALLBACK.projects };
		wonRfqs = { c: FALLBACK.won };
		lostRfqs = { c: FALLBACK.lost };
		pipelineValue = { total: FALLBACK.pipeline };
		wonValue = { total: FALLBACK.wonVal };
		recentActivity = { results: FALLBACK.activity };
		rfqList = { results: FALLBACK.rfqs };
		detailRfq = FALLBACK.detail;
		topCustomers = { results: FALLBACK.customers };
		overdueList = { results: FALLBACK.overdue };
		dueSoonList = { results: FALLBACK.dueSoon };
		attachments = { results: FALLBACK.attachments };
	}
	function formatCurrency(val) {
		const sym = currencySymbol("INR");
		if (!val) return `${sym}0`;
		if (val >= 1e7) return `${sym}${(val / 1e7).toFixed(2)} Cr`;
		if (val >= 1e5) return `${sym}${(val / 1e5).toFixed(1)} L`;
		return `${sym}${val.toLocaleString("en-IN")}`;
	}
	function formatDate(d) {
		return d ? new Date(d).toLocaleDateString("en-IN", {
			day: "numeric",
			month: "short"
		}) : "—";
	}
	return renderTemplate`<html lang="en" data-astro-cid-djksbqo7><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><title>Demo Tour — MfgCal RFQ Tracker</title><link rel="preload" href="/fonts/inter-latin-wght-normal.woff2" as="font" type="font/woff2" crossorigin><meta name="robots" content="noindex, nofollow">${renderHead($$result)}</head><body class="bg-[#0f1117] text-[#e4e4e7] antialiased overflow-hidden" data-astro-cid-djksbqo7><!-- Progress Bar --><div class="fixed top-0 left-0 right-0 h-1 bg-[#1a1d27] z-50" data-astro-cid-djksbqo7><div id="progress" class="progress-bar h-full bg-gradient-to-r from-indigo-500 to-purple-500" style="width:0%" data-astro-cid-djksbqo7></div></div><!-- Scene Indicator --><div class="fixed top-4 right-6 z-50 flex items-center gap-2" data-astro-cid-djksbqo7><span id="scene-label" class="text-xs text-[#a1a1aa] font-medium" data-astro-cid-djksbqo7>Dashboard</span><div class="flex gap-1.5" id="dots" data-astro-cid-djksbqo7>${[
		1,
		2,
		3,
		4,
		5,
		6,
		7
	].map((i) => renderTemplate`<div class="w-2 h-2 rounded-full bg-[#27272a] transition-colors duration-300"${addAttribute(i, "data-dot")} data-astro-cid-djksbqo7></div>`)}</div></div><!-- Branding --><div class="fixed top-4 left-6 z-50" data-astro-cid-djksbqo7><span class="text-lg font-semibold tracking-tight" data-astro-cid-djksbqo7>MfgCal</span><span class="text-xs text-[#71717a] ml-2" data-astro-cid-djksbqo7>RFQ Tracker</span></div><div id="tour-container" data-astro-cid-djksbqo7><!-- Scene 1: Dashboard --><div class="scene active zoom-in p-8 pt-16" data-scene="1" data-duration="6000" data-astro-cid-djksbqo7><div class="max-w-6xl mx-auto space-y-6" data-astro-cid-djksbqo7><div class="slide-up" data-astro-cid-djksbqo7><h1 class="heading-1-workspace" data-astro-cid-djksbqo7>Welcome back, Rajesh</h1><p class="text-[#71717a] text-sm mt-1" data-astro-cid-djksbqo7>Here's what's happening in your workspace.</p></div><div class="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3" data-astro-cid-djksbqo7>${[
		{
			label: "Active RFQs",
			value: activeRfqs?.c || 47,
			color: "indigo"
		},
		{
			label: "Due This Week",
			value: dueThisWeek?.c || 12,
			color: "amber"
		},
		{
			label: "Overdue",
			value: overdueRfqs?.c || 2,
			color: "red"
		},
		{
			label: "Projects",
			value: projectCount?.c || 18,
			color: "indigo"
		},
		{
			label: "Won RFQs",
			value: wonRfqs?.c || 31,
			color: "emerald"
		},
		{
			label: "Lost RFQs",
			value: lostRfqs?.c || 8,
			color: "red"
		},
		{
			label: "Pipeline",
			value: formatCurrency(pipelineValue?.total || 184e5),
			color: "purple",
			isText: true
		}
	].map((kpi, i) => renderTemplate`<div${addAttribute(`bg-[#1a1d27] border border-[#27272a] rounded-xl p-4 metric-animate stagger-${i + 1}`, "class")} data-astro-cid-djksbqo7><p${addAttribute(`text-2xl font-bold ${kpi.color === "indigo" ? "text-indigo-400" : kpi.color === "amber" ? "text-amber-400" : kpi.color === "red" ? "text-red-400" : kpi.color === "emerald" ? "text-emerald-400" : "text-purple-400"}`, "class")} data-astro-cid-djksbqo7>${kpi.isText ? kpi.value : kpi.value}</p><p class="text-xs text-[#71717a] mt-1" data-astro-cid-djksbqo7>${kpi.label}</p></div>`)}</div><div class="grid lg:grid-cols-2 gap-6" data-astro-cid-djksbqo7><div class="bg-[#1a1d27] border border-[#27272a] rounded-xl p-5 slide-up stagger-4" data-astro-cid-djksbqo7><h3 class="heading-3-label mb-3" data-astro-cid-djksbqo7>Recent Activity</h3><div class="space-y-3" data-astro-cid-djksbqo7>${recentActivity.results.slice(0, 5).map((a) => renderTemplate`<div class="flex items-start gap-3" data-astro-cid-djksbqo7><div${addAttribute(`w-2 h-2 rounded-full mt-1.5 ${a.type === "won" ? "bg-emerald-400" : a.type === "lost" ? "bg-red-400" : a.type === "created" ? "bg-indigo-400" : "bg-amber-400"}`, "class")} data-astro-cid-djksbqo7></div><div class="flex-1 min-w-0" data-astro-cid-djksbqo7><p class="text-sm truncate" data-astro-cid-djksbqo7>${a.description}</p><p class="text-xs text-[#52525b]" data-astro-cid-djksbqo7>${formatDate(a.created_at)}</p></div></div>`)}</div></div><div class="bg-[#1a1d27] border border-[#27272a] rounded-xl p-5 slide-up stagger-5" data-astro-cid-djksbqo7><h3 class="heading-3-label mb-3" data-astro-cid-djksbqo7>Pipeline Summary</h3><div class="space-y-4" data-astro-cid-djksbqo7><div data-astro-cid-djksbqo7><p class="text-xs text-[#71717a]" data-astro-cid-djksbqo7>Active Pipeline</p><p class="text-xl font-bold text-indigo-400" data-astro-cid-djksbqo7>${formatCurrency(pipelineValue?.total || 184e5)}</p></div><div data-astro-cid-djksbqo7><p class="text-xs text-[#71717a]" data-astro-cid-djksbqo7>Won Value</p><p class="text-xl font-bold text-emerald-400" data-astro-cid-djksbqo7>${formatCurrency(wonValue?.total || 925e4)}</p></div><div class="pt-2 border-t border-[#27272a]" data-astro-cid-djksbqo7><p class="text-xs text-[#71717a]" data-astro-cid-djksbqo7>Win Rate</p><p class="text-lg font-semibold" data-astro-cid-djksbqo7>${wonRfqs?.c && lostRfqs?.c ? Math.round(wonRfqs.c / (wonRfqs.c + lostRfqs.c) * 100) : 79}%</p></div></div></div></div></div></div><!-- Scene 2: RFQ List --><div class="scene p-8 pt-16" data-scene="2" data-duration="8000" data-astro-cid-djksbqo7><div class="max-w-6xl mx-auto space-y-6" data-astro-cid-djksbqo7><div class="slide-up flex items-center justify-between" data-astro-cid-djksbqo7><div data-astro-cid-djksbqo7><h1 class="heading-1-workspace" data-astro-cid-djksbqo7>RFQ Tracker</h1><p class="text-[#71717a] text-sm mt-1" data-astro-cid-djksbqo7>${rfqList.results.length > 0 ? "150 RFQs" : "150 RFQs"}</p></div><div class="flex gap-2" data-astro-cid-djksbqo7><div class="px-4 py-2 border border-[#27272a] rounded-lg text-sm text-[#a1a1aa]" data-astro-cid-djksbqo7>Pipeline</div><div class="px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm font-medium" data-astro-cid-djksbqo7>+ New RFQ</div></div></div><!-- Search / Filter bar --><div class="flex gap-3 slide-up stagger-1" data-astro-cid-djksbqo7><div class="flex-1 bg-[#1a1d27] border border-[#27272a] rounded-lg px-4 py-2.5 text-sm text-[#52525b]" data-astro-cid-djksbqo7>Search RFQs by number, part, customer...</div><div class="px-3 py-2 border border-[#27272a] rounded-lg text-sm text-[#a1a1aa]" data-astro-cid-djksbqo7>Status ▾</div><div class="px-3 py-2 border border-[#27272a] rounded-lg text-sm text-[#a1a1aa]" data-astro-cid-djksbqo7>Priority ▾</div></div><!-- RFQ Table --><div class="bg-[#1a1d27] border border-[#27272a] rounded-xl overflow-hidden slide-up stagger-2" data-astro-cid-djksbqo7><table class="w-full text-sm" data-astro-cid-djksbqo7><thead class="border-b border-[#27272a] text-[#71717a]" data-astro-cid-djksbqo7><tr data-astro-cid-djksbqo7><th class="text-left p-3 font-medium" data-astro-cid-djksbqo7>RFQ #</th><th class="text-left p-3 font-medium" data-astro-cid-djksbqo7>Customer</th><th class="text-left p-3 font-medium" data-astro-cid-djksbqo7>Part</th><th class="text-left p-3 font-medium" data-astro-cid-djksbqo7>Material</th><th class="text-left p-3 font-medium" data-astro-cid-djksbqo7>Status</th><th class="text-left p-3 font-medium" data-astro-cid-djksbqo7>Priority</th><th class="text-right p-3 font-medium" data-astro-cid-djksbqo7>Value</th></tr></thead><tbody data-astro-cid-djksbqo7>${rfqList.results.map((r, i) => renderTemplate`<tr${addAttribute(`border-b border-[#27272a]/50 hover:bg-[#27272a]/30 metric-animate stagger-${i + 1}`, "class")} data-astro-cid-djksbqo7><td class="p-3 font-mono text-indigo-400" data-astro-cid-djksbqo7>${r.rfq_number}</td><td class="p-3" data-astro-cid-djksbqo7>${r.customer_name || "—"}</td><td class="p-3 text-[#a1a1aa]" data-astro-cid-djksbqo7>${r.part_name}</td><td class="p-3 text-[#71717a]" data-astro-cid-djksbqo7>${r.material}</td><td class="p-3" data-astro-cid-djksbqo7><span${addAttribute(`text-xs px-2 py-0.5 rounded-full ${r.status === "won" ? "bg-emerald-500/10 text-emerald-400" : r.status === "lost" ? "bg-red-500/10 text-red-400" : r.status === "costing" ? "bg-amber-500/10 text-amber-400" : r.status === "quote_sent" ? "bg-indigo-500/10 text-indigo-400" : "bg-blue-500/10 text-blue-400"}`, "class")} data-astro-cid-djksbqo7>${r.status === "quote_sent" ? "Quote Sent" : r.status.charAt(0).toUpperCase() + r.status.slice(1)}</span></td><td class="p-3" data-astro-cid-djksbqo7><span${addAttribute(`text-xs font-medium ${r.priority === "critical" ? "text-red-400" : r.priority === "high" ? "text-orange-400" : r.priority === "medium" ? "text-amber-400" : "text-[#71717a]"}`, "class")} data-astro-cid-djksbqo7>${r.priority.charAt(0).toUpperCase() + r.priority.slice(1)}</span></td><td class="p-3 text-right font-medium" data-astro-cid-djksbqo7>${formatCurrency(r.estimated_value)}</td></tr>`)}</tbody></table></div></div></div><!-- Scene 3: RFQ Detail --><div class="scene p-8 pt-16" data-scene="3" data-duration="8000" data-astro-cid-djksbqo7><div class="max-w-5xl mx-auto space-y-6" data-astro-cid-djksbqo7>${detailRfq ? renderTemplate`${renderComponent($$result, "Fragment", Fragment, {}, { "default": ($$result) => renderTemplate`<div class="slide-up flex items-center gap-4" data-astro-cid-djksbqo7><h1 class="heading-1-workspace font-mono text-indigo-400" data-astro-cid-djksbqo7>${detailRfq.rfq_number}</h1><span class="text-xs px-2.5 py-1 rounded-full bg-amber-500/10 text-amber-400 font-medium" data-astro-cid-djksbqo7>Costing</span><span class="text-xs px-2.5 py-1 rounded-full bg-orange-500/10 text-orange-400 font-medium" data-astro-cid-djksbqo7>High Priority</span></div><div class="grid md:grid-cols-2 gap-6" data-astro-cid-djksbqo7><div class="bg-[#1a1d27] border border-[#27272a] rounded-xl p-5 slide-up stagger-1 highlight-pulse" data-astro-cid-djksbqo7><h3 class="heading-3-label mb-3" data-astro-cid-djksbqo7>Customer Information</h3><div class="space-y-2 text-sm" data-astro-cid-djksbqo7><div class="flex justify-between" data-astro-cid-djksbqo7><span class="text-[#71717a]" data-astro-cid-djksbqo7>Company</span><span data-astro-cid-djksbqo7>${detailRfq.company_name}</span></div><div class="flex justify-between" data-astro-cid-djksbqo7><span class="text-[#71717a]" data-astro-cid-djksbqo7>Contact</span><span data-astro-cid-djksbqo7>${detailRfq.contact_person}</span></div><div class="flex justify-between" data-astro-cid-djksbqo7><span class="text-[#71717a]" data-astro-cid-djksbqo7>Email</span><span class="text-indigo-400" data-astro-cid-djksbqo7>${detailRfq.customer_email}</span></div><div class="flex justify-between" data-astro-cid-djksbqo7><span class="text-[#71717a]" data-astro-cid-djksbqo7>Location</span><span data-astro-cid-djksbqo7>${detailRfq.customer_location || "Pune"}</span></div></div></div><div class="bg-[#1a1d27] border border-[#27272a] rounded-xl p-5 slide-up stagger-2" data-astro-cid-djksbqo7><h3 class="heading-3-label mb-3" data-astro-cid-djksbqo7>Product Information</h3><div class="space-y-2 text-sm" data-astro-cid-djksbqo7><div class="flex justify-between" data-astro-cid-djksbqo7><span class="text-[#71717a]" data-astro-cid-djksbqo7>Part Name</span><span data-astro-cid-djksbqo7>${detailRfq.part_name}</span></div><div class="flex justify-between" data-astro-cid-djksbqo7><span class="text-[#71717a]" data-astro-cid-djksbqo7>Material</span><span data-astro-cid-djksbqo7>${detailRfq.material}</span></div><div class="flex justify-between" data-astro-cid-djksbqo7><span class="text-[#71717a]" data-astro-cid-djksbqo7>Thickness</span><span data-astro-cid-djksbqo7>${detailRfq.thickness}mm</span></div><div class="flex justify-between" data-astro-cid-djksbqo7><span class="text-[#71717a]" data-astro-cid-djksbqo7>Quantity</span><span data-astro-cid-djksbqo7>${detailRfq.quantity?.toLocaleString()} pcs</span></div></div></div><div class="bg-[#1a1d27] border border-[#27272a] rounded-xl p-5 slide-up stagger-3" data-astro-cid-djksbqo7><h3 class="heading-3-label mb-3" data-astro-cid-djksbqo7>Commercial Information</h3><div class="space-y-2 text-sm" data-astro-cid-djksbqo7><div class="flex justify-between" data-astro-cid-djksbqo7><span class="text-[#71717a]" data-astro-cid-djksbqo7>Estimated Value</span><span class="font-semibold text-emerald-400" data-astro-cid-djksbqo7>${formatCurrency(detailRfq.estimated_value)}</span></div><div class="flex justify-between" data-astro-cid-djksbqo7><span class="text-[#71717a]" data-astro-cid-djksbqo7>Target Price</span><span data-astro-cid-djksbqo7>${formatCurrency(detailRfq.target_price)}/pc</span></div><div class="flex justify-between" data-astro-cid-djksbqo7><span class="text-[#71717a]" data-astro-cid-djksbqo7>Win Probability</span><span data-astro-cid-djksbqo7>${detailRfq.win_probability}%</span></div><div class="flex justify-between" data-astro-cid-djksbqo7><span class="text-[#71717a]" data-astro-cid-djksbqo7>Source</span><span data-astro-cid-djksbqo7>${detailRfq.rfq_source}</span></div></div></div><div class="bg-[#1a1d27] border border-[#27272a] rounded-xl p-5 slide-up stagger-4" data-astro-cid-djksbqo7><h3 class="heading-3-label mb-3" data-astro-cid-djksbqo7>Timeline</h3><div class="space-y-2 text-sm" data-astro-cid-djksbqo7><div class="flex justify-between" data-astro-cid-djksbqo7><span class="text-[#71717a]" data-astro-cid-djksbqo7>Received</span><span data-astro-cid-djksbqo7>${formatDate(detailRfq.rfq_received_date)}</span></div><div class="flex justify-between" data-astro-cid-djksbqo7><span class="text-[#71717a]" data-astro-cid-djksbqo7>Due Date</span><span class="text-amber-400" data-astro-cid-djksbqo7>${formatDate(detailRfq.due_date)}</span></div><div class="flex justify-between" data-astro-cid-djksbqo7><span class="text-[#71717a]" data-astro-cid-djksbqo7>SOP Date</span><span data-astro-cid-djksbqo7>${formatDate(detailRfq.sop_date)}</span></div></div></div></div><!-- Technical Info & Attachments --><div class="grid md:grid-cols-2 gap-6" data-astro-cid-djksbqo7><div class="bg-[#1a1d27] border border-[#27272a] rounded-xl p-5 slide-up stagger-5" data-astro-cid-djksbqo7><h3 class="heading-3-label mb-3" data-astro-cid-djksbqo7>Technical Information</h3><div class="flex flex-wrap gap-2" data-astro-cid-djksbqo7>${detailRfq.drawing_2d_available ? renderTemplate`<span class="text-xs px-2 py-1 rounded bg-emerald-500/10 text-emerald-400" data-astro-cid-djksbqo7>2D Drawing ✓</span>` : renderTemplate`<span class="text-xs px-2 py-1 rounded bg-[#27272a] text-[#52525b]" data-astro-cid-djksbqo7>2D Drawing ✗</span>`}${detailRfq.drawing_3d_available ? renderTemplate`<span class="text-xs px-2 py-1 rounded bg-emerald-500/10 text-emerald-400" data-astro-cid-djksbqo7>3D Model ✓</span>` : renderTemplate`<span class="text-xs px-2 py-1 rounded bg-[#27272a] text-[#52525b]" data-astro-cid-djksbqo7>3D Model ✗</span>`}${detailRfq.step_file_available ? renderTemplate`<span class="text-xs px-2 py-1 rounded bg-emerald-500/10 text-emerald-400" data-astro-cid-djksbqo7>STEP File ✓</span>` : renderTemplate`<span class="text-xs px-2 py-1 rounded bg-[#27272a] text-[#52525b]" data-astro-cid-djksbqo7>STEP File ✗</span>`}${detailRfq.dxf_file_available ? renderTemplate`<span class="text-xs px-2 py-1 rounded bg-emerald-500/10 text-emerald-400" data-astro-cid-djksbqo7>DXF File ✓</span>` : renderTemplate`<span class="text-xs px-2 py-1 rounded bg-[#27272a] text-[#52525b]" data-astro-cid-djksbqo7>DXF File ✗</span>`}</div></div><div class="bg-[#1a1d27] border border-[#27272a] rounded-xl p-5 slide-up stagger-6" data-astro-cid-djksbqo7><h3 class="heading-3-label mb-3" data-astro-cid-djksbqo7>Attachments</h3><div class="space-y-2" data-astro-cid-djksbqo7>${attachments.results.length > 0 ? attachments.results.map((a) => renderTemplate`<div class="flex items-center gap-2 text-sm" data-astro-cid-djksbqo7><svg class="w-4 h-4 text-[#71717a]" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" data-astro-cid-djksbqo7><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z" data-astro-cid-djksbqo7></path><path d="M14 2v6h6M16 13H8M16 17H8M10 9H8" data-astro-cid-djksbqo7></path></svg><span class="truncate" data-astro-cid-djksbqo7>${a.file_name}</span><span class="text-[#52525b] text-xs ml-auto" data-astro-cid-djksbqo7>${(a.file_size / 1024 / 1024).toFixed(1)} MB</span></div>`) : renderTemplate`<p class="text-sm text-[#52525b]" data-astro-cid-djksbqo7>Customer_Drawing_2026-1045.pdf, Motor_Mount_Bracket_RevA.step</p>`}</div></div></div>` })}` : renderTemplate`<div class="text-center py-20" data-astro-cid-djksbqo7><p class="text-[#71717a]" data-astro-cid-djksbqo7>Loading RFQ details...</p></div>`}</div></div><!-- Scene 4: Customer Database --><div class="scene p-8 pt-16" data-scene="4" data-duration="6000" data-astro-cid-djksbqo7><div class="max-w-6xl mx-auto space-y-6" data-astro-cid-djksbqo7><div class="slide-up" data-astro-cid-djksbqo7><h1 class="heading-1-workspace" data-astro-cid-djksbqo7>Customers</h1><p class="text-[#71717a] text-sm mt-1" data-astro-cid-djksbqo7>25 manufacturing customers</p></div><div class="grid sm:grid-cols-2 lg:grid-cols-3 gap-4" data-astro-cid-djksbqo7>${topCustomers.results.map((c, i) => renderTemplate`<div${addAttribute(`bg-[#1a1d27] border border-[#27272a] rounded-xl p-5 slide-up stagger-${i + 1} ${i < 2 ? "highlight-pulse" : ""}`, "class")} data-astro-cid-djksbqo7><h3 class="card-title mb-3" data-astro-cid-djksbqo7>${c.company_name}</h3><div class="space-y-2 text-xs" data-astro-cid-djksbqo7><div class="flex justify-between" data-astro-cid-djksbqo7><span class="text-[#71717a]" data-astro-cid-djksbqo7>Contact</span><span data-astro-cid-djksbqo7>${c.contact_person}</span></div><div class="flex justify-between" data-astro-cid-djksbqo7><span class="text-[#71717a]" data-astro-cid-djksbqo7>RFQs</span><span class="font-semibold" data-astro-cid-djksbqo7>${c.rfq_count}</span></div><div class="flex justify-between" data-astro-cid-djksbqo7><span class="text-[#71717a]" data-astro-cid-djksbqo7>Win Rate</span><span class="text-emerald-400" data-astro-cid-djksbqo7>${c.rfq_count > 0 ? Math.round(c.won_count / c.rfq_count * 100) : 0}%</span></div><div class="flex justify-between" data-astro-cid-djksbqo7><span class="text-[#71717a]" data-astro-cid-djksbqo7>Revenue</span><span class="font-semibold" data-astro-cid-djksbqo7>${formatCurrency(c.revenue || 0)}</span></div></div></div>`)}</div></div></div><!-- Scene 5: Due Date Tracking --><div class="scene p-8 pt-16" data-scene="5" data-duration="6000" data-astro-cid-djksbqo7><div class="max-w-5xl mx-auto space-y-6" data-astro-cid-djksbqo7><div class="slide-up" data-astro-cid-djksbqo7><h1 class="heading-1-workspace" data-astro-cid-djksbqo7>Due Date Tracking</h1><p class="text-[#71717a] text-sm mt-1" data-astro-cid-djksbqo7>Never miss a deadline</p></div><div class="grid md:grid-cols-2 gap-6" data-astro-cid-djksbqo7><div class="bg-[#1a1d27] border border-red-500/30 rounded-xl p-5 slide-up stagger-1" data-astro-cid-djksbqo7><h3 class="card-title text-red-400 mb-3 flex items-center gap-2" data-astro-cid-djksbqo7><span class="w-2 h-2 bg-red-400 rounded-full animate-pulse" data-astro-cid-djksbqo7></span> Overdue (${overdueList.results.length})</h3><div class="space-y-3" data-astro-cid-djksbqo7>${overdueList.results.map((r) => renderTemplate`<div class="flex items-center justify-between text-sm" data-astro-cid-djksbqo7><div data-astro-cid-djksbqo7><span class="font-mono text-red-400" data-astro-cid-djksbqo7>${r.rfq_number}</span><span class="text-[#71717a] ml-2" data-astro-cid-djksbqo7>${r.part_name}</span></div><span class="text-xs text-red-400" data-astro-cid-djksbqo7>${formatDate(r.due_date)}</span></div>`)}</div></div><div class="bg-[#1a1d27] border border-amber-500/30 rounded-xl p-5 slide-up stagger-2" data-astro-cid-djksbqo7><h3 class="card-title text-amber-400 mb-3 flex items-center gap-2" data-astro-cid-djksbqo7><span class="w-2 h-2 bg-amber-400 rounded-full" data-astro-cid-djksbqo7></span> Due This Week (${dueSoonList.results.length})</h3><div class="space-y-3" data-astro-cid-djksbqo7>${dueSoonList.results.slice(0, 5).map((r) => renderTemplate`<div class="flex items-center justify-between text-sm" data-astro-cid-djksbqo7><div data-astro-cid-djksbqo7><span class="font-mono text-amber-400" data-astro-cid-djksbqo7>${r.rfq_number}</span><span class="text-[#71717a] ml-2" data-astro-cid-djksbqo7>${r.part_name}</span></div><span class="text-xs text-amber-400" data-astro-cid-djksbqo7>${formatDate(r.due_date)}</span></div>`)}</div></div></div></div></div><!-- Scene 6: Activity & Notifications --><div class="scene p-8 pt-16" data-scene="6" data-duration="6000" data-astro-cid-djksbqo7><div class="max-w-5xl mx-auto space-y-6" data-astro-cid-djksbqo7><div class="slide-up" data-astro-cid-djksbqo7><h1 class="heading-1-workspace" data-astro-cid-djksbqo7>Activity & Notifications</h1><p class="text-[#71717a] text-sm mt-1" data-astro-cid-djksbqo7>Real-time updates on all RFQ activity</p></div><div class="bg-[#1a1d27] border border-[#27272a] rounded-xl p-5 slide-up stagger-1" data-astro-cid-djksbqo7><div class="space-y-4" data-astro-cid-djksbqo7>${recentActivity.results.slice(0, 8).map((a, i) => renderTemplate`<div${addAttribute(`flex items-start gap-4 metric-animate stagger-${i + 1}`, "class")} data-astro-cid-djksbqo7><div${addAttribute(`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 ${a.type === "won" ? "bg-emerald-500/10" : a.type === "lost" ? "bg-red-500/10" : a.type === "created" ? "bg-indigo-500/10" : a.type === "quote_sent" ? "bg-purple-500/10" : "bg-amber-500/10"}`, "class")} data-astro-cid-djksbqo7>${a.type === "won" && renderTemplate`<svg class="w-4 h-4 text-emerald-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" data-astro-cid-djksbqo7><path d="M22 11.08V12a10 10 0 11-5.93-9.14M22 4L12 14.01l-3-3" data-astro-cid-djksbqo7></path></svg>`}${a.type === "lost" && renderTemplate`<svg class="w-4 h-4 text-red-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" data-astro-cid-djksbqo7><circle cx="12" cy="12" r="10" data-astro-cid-djksbqo7></circle><path d="M15 9l-6 6M9 9l6 6" data-astro-cid-djksbqo7></path></svg>`}${a.type === "created" && renderTemplate`<svg class="w-4 h-4 text-indigo-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" data-astro-cid-djksbqo7><path d="M12 5v14M5 12h14" data-astro-cid-djksbqo7></path></svg>`}${a.type === "quote_sent" && renderTemplate`<svg class="w-4 h-4 text-purple-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" data-astro-cid-djksbqo7><path d="M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z" data-astro-cid-djksbqo7></path></svg>`}${![
		"won",
		"lost",
		"created",
		"quote_sent"
	].includes(a.type) && renderTemplate`<svg class="w-4 h-4 text-amber-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" data-astro-cid-djksbqo7><circle cx="12" cy="12" r="10" data-astro-cid-djksbqo7></circle><path d="M12 6v6l4 2" data-astro-cid-djksbqo7></path></svg>`}</div><div class="flex-1 min-w-0" data-astro-cid-djksbqo7><p class="text-sm" data-astro-cid-djksbqo7>${a.description}</p><p class="text-xs text-[#52525b] mt-0.5" data-astro-cid-djksbqo7>${formatDate(a.created_at)}</p></div></div>`)}</div></div></div></div><!-- Scene 7: Return to Dashboard / Branding --><div class="scene p-8 pt-16" data-scene="7" data-duration="6000" data-astro-cid-djksbqo7><div class="max-w-4xl mx-auto flex flex-col items-center justify-center min-h-[80vh] text-center space-y-8" data-astro-cid-djksbqo7><div class="slide-up" data-astro-cid-djksbqo7><h1 class="heading-1-hero" data-astro-cid-djksbqo7>MfgCal Workspace</h1><p class="text-[#71717a] text-lg mt-2" data-astro-cid-djksbqo7>RFQ Tracker for Manufacturing Companies</p></div><div class="grid grid-cols-2 sm:grid-cols-4 gap-4 slide-up stagger-2" data-astro-cid-djksbqo7><div class="bg-[#1a1d27] border border-[#27272a] rounded-xl p-5" data-astro-cid-djksbqo7><p class="text-2xl font-bold text-indigo-400" data-astro-cid-djksbqo7>${formatCurrency(pipelineValue?.total || 184e5)}</p><p class="text-xs text-[#71717a] mt-1" data-astro-cid-djksbqo7>Pipeline Value</p></div><div class="bg-[#1a1d27] border border-[#27272a] rounded-xl p-5" data-astro-cid-djksbqo7><p class="text-2xl font-bold text-emerald-400" data-astro-cid-djksbqo7>${activeRfqs?.c || 47}</p><p class="text-xs text-[#71717a] mt-1" data-astro-cid-djksbqo7>Active RFQs</p></div><div class="bg-[#1a1d27] border border-[#27272a] rounded-xl p-5" data-astro-cid-djksbqo7><p class="text-2xl font-bold text-emerald-400" data-astro-cid-djksbqo7>${wonRfqs?.c || 31}</p><p class="text-xs text-[#71717a] mt-1" data-astro-cid-djksbqo7>Won RFQs</p></div><div class="bg-[#1a1d27] border border-[#27272a] rounded-xl p-5" data-astro-cid-djksbqo7><p class="text-2xl font-bold text-purple-400" data-astro-cid-djksbqo7>${formatCurrency(wonValue?.total || 925e4)}</p><p class="text-xs text-[#71717a] mt-1" data-astro-cid-djksbqo7>Won Value</p></div></div><div class="slide-up stagger-4 pt-8 space-y-2" data-astro-cid-djksbqo7><p class="text-sm text-[#a1a1aa]" data-astro-cid-djksbqo7>Precision Manufacturing Solutions Pvt Ltd, Pune</p><p class="text-xs text-[#52525b]" data-astro-cid-djksbqo7>150 RFQs • 25 Customers • 18 Projects • 300+ Activities</p></div></div></div></div><!-- Controls --><div class="controls" data-astro-cid-djksbqo7><div class="flex items-center gap-3 bg-[#1a1d27]/90 backdrop-blur-md border border-[#27272a] rounded-full px-4 py-2.5 shadow-xl" data-astro-cid-djksbqo7><button id="btn-prev" class="p-1.5 rounded-full hover:bg-[#27272a] transition-colors" aria-label="Previous" data-astro-cid-djksbqo7><svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" data-astro-cid-djksbqo7><path d="M15 19l-7-7 7-7" data-astro-cid-djksbqo7></path></svg></button><button id="btn-play" class="p-2 rounded-full bg-indigo-600 hover:bg-indigo-700 transition-colors" aria-label="Play/Pause" data-astro-cid-djksbqo7><svg id="icon-play" class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" data-astro-cid-djksbqo7><polygon points="5 3 19 12 5 21 5 3" fill="currentColor" data-astro-cid-djksbqo7></polygon></svg><svg id="icon-pause" class="w-5 h-5 hidden" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" data-astro-cid-djksbqo7><rect x="6" y="4" width="4" height="16" fill="currentColor" data-astro-cid-djksbqo7></rect><rect x="14" y="4" width="4" height="16" fill="currentColor" data-astro-cid-djksbqo7></rect></svg></button><button id="btn-next" class="p-1.5 rounded-full hover:bg-[#27272a] transition-colors" aria-label="Next" data-astro-cid-djksbqo7><svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" data-astro-cid-djksbqo7><path d="M9 5l7 7-7 7" data-astro-cid-djksbqo7></path></svg></button><div class="w-px h-5 bg-[#27272a]" data-astro-cid-djksbqo7></div><span id="timer" class="text-xs text-[#71717a] font-mono w-8 text-center" data-astro-cid-djksbqo7>0:06</span></div></div><script>
    const scenes = document.querySelectorAll('.scene');
    const labels = ['Dashboard', 'RFQ List', 'RFQ Detail', 'Customers', 'Due Dates', 'Activity', 'Summary'];
    const dots = document.querySelectorAll('[data-dot]');
    const progress = document.getElementById('progress');
    const sceneLabel = document.getElementById('scene-label');
    const btnPlay = document.getElementById('btn-play');
    const btnPrev = document.getElementById('btn-prev');
    const btnNext = document.getElementById('btn-next');
    const iconPlay = document.getElementById('icon-play');
    const iconPause = document.getElementById('icon-pause');
    const timer = document.getElementById('timer');

    let current = 0;
    let playing = false;
    let timeout = null;
    let elapsed = 0;
    let interval = null;

    function getDuration(i) { return parseInt(scenes[i].dataset.duration) || 6000; }

    function showScene(idx) {
      scenes.forEach((s, i) => { s.classList.toggle('active', i === idx); s.classList.toggle('zoom-in', i === idx); });
      dots.forEach((d, i) => { d.style.backgroundColor = i === idx ? '#6366f1' : '#27272a'; });
      sceneLabel.textContent = labels[idx];
      const total = Array.from(scenes).reduce((a, s) => a + parseInt(s.dataset.duration), 0);
      let before = 0; for (let i = 0; i < idx; i++) before += parseInt(scenes[i].dataset.duration);
      progress.style.width = Math.round(((before + getDuration(idx)) / total) * 100) + '%';
    }

    function updateTimer() {
      const remaining = Math.max(0, Math.ceil((getDuration(current) - elapsed) / 1000));
      const m = Math.floor(remaining / 60); const s = remaining % 60;
      timer.textContent = m + ':' + String(s).padStart(2, '0');
    }

    function startScene() {
      elapsed = 0; updateTimer();
      clearInterval(interval);
      interval = setInterval(() => { elapsed += 100; updateTimer(); }, 100);
      timeout = setTimeout(() => { next(); }, getDuration(current));
    }

    function next() { clearTimeout(timeout); clearInterval(interval); current = (current + 1) % scenes.length; showScene(current); if (playing) startScene(); else updateTimer(); }
    function prev() { clearTimeout(timeout); clearInterval(interval); current = (current - 1 + scenes.length) % scenes.length; showScene(current); if (playing) startScene(); else { elapsed = 0; updateTimer(); } }

    function play() { playing = true; iconPlay.classList.add('hidden'); iconPause.classList.remove('hidden'); startScene(); }
    function pause() { playing = false; iconPlay.classList.remove('hidden'); iconPause.classList.add('hidden'); clearTimeout(timeout); clearInterval(interval); }

    btnPlay.addEventListener('click', () => { playing ? pause() : play(); });
    btnNext.addEventListener('click', next);
    btnPrev.addEventListener('click', prev);

    document.addEventListener('keydown', (e) => {
      if (e.key === ' ' || e.key === 'k') { e.preventDefault(); playing ? pause() : play(); }
      if (e.key === 'ArrowRight' || e.key === 'l') next();
      if (e.key === 'ArrowLeft' || e.key === 'j') prev();
      if (e.key === 'f') document.documentElement.requestFullscreen?.();
      if (e.key === 'Escape') document.exitFullscreen?.();
    });

    // Auto-start on load
    showScene(0);
    updateTimer();
    // Start automatically after 1 second
    setTimeout(play, 1000);
  <\/script></body></html>`;
}, "C:/Sheet Metal Calculator/src/pages/workspace/demo-tour.astro", void 0);
var $$file = "C:/Sheet Metal Calculator/src/pages/workspace/demo-tour.astro";
var $$url = "/workspace/demo-tour/";
//#endregion
//#region \0virtual:astro:page:src/pages/workspace/demo-tour@_@astro
var page = () => demo_tour_exports;
//#endregion
export { page };
